import { useState } from "react"
import { ArrowRight01Icon } from "@/components/icons/ArrowRight01Icon"
import type { AccountPolicy, RecoveryPreference, SetupView } from "../../../shared/contract"
import { Button } from "@/components/arc/button/button"
import { Drawer, DrawerContent } from "@/components/arc/drawer/drawer"
import { EmptyState } from "@/components/arc/empty-state/empty-state"
import { NumberField } from "@/components/arc/number-field/number-field"
import SegmentedControl from "@/components/arc/segmented-control/segmented-control"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import { Switch } from "@/components/arc/switch/switch"
import { useResult } from "@/lib/use-result"
import { BEHAVIORS, MAIN_LIMITS, MORE_POSITION_LIMITS, RECOVERY_HINT, RECOVERY_TITLE, TIMING_LIMITS, type LimitsDraft, draftFromPolicy, draftNumber, limitErrors, limitsChanged, moreLimitsTouched, numberDraft, policyFromDraft, setFlag, withLimits } from "./limits"
import { TextField } from "@/features/connections/TextField"
import { RegionNote } from "./RegionNote"
import styles from "./sheet.module.css"

function Form({ setup, accountId, policy, onClose }: { setup: SetupView; accountId: string; policy: AccountPolicy; onClose: (saved: boolean) => void }) {
  const [draft, setDraft] = useState<LimitsDraft>(() => draftFromPolicy(policy))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const errors = limitErrors(draft)
  const changed = limitsChanged(draft, policy)
  const canSave = changed && Object.keys(errors).length === 0
  const [more, setMore] = useState(false)
  // A changed limit, or one that cannot be saved, is never folded away.
  const moreHeld = moreLimitsTouched(draft, policy)

  async function save() {
    setSaving(true)
    setError(null)
    // The engine takes the whole setup; only this account's limits differ from the saved one. Main asks the owner first.
    const result = await window.copytrading.act.updateAccountLimits({ configuration: withLimits(setup.configuration, accountId, policyFromDraft(draft, policy)) })
    setSaving(false)
    if (result.ok) onClose(true)
    else if (!result.cancelled) setError(`${accountId}: ${result.error}`)
  }

  // A dollar amount or percent is kept exactly as typed (a stepper would round it to its step), as Connections keeps it.
  const amount = ({ key, title, hint }: (typeof MAIN_LIMITS)[number]) => (
    <TextField
      key={key}
      id={`limit-${key}`}
      label={key.endsWith("_usd") ? `${title} ($)` : title}
      hint={hint}
      error={errors[key]}
      value={draft[key]}
      onChange={(value) => setDraft((d) => ({ ...d, [key]: value }))}
      inputMode="decimal"
    />
  )
  // A count or a number of seconds is whole, so a stepper suits it; a field that was not touched keeps its saved text.
  const count = ({ key, title, hint }: (typeof TIMING_LIMITS)[number]) => (
    // The field spans the sheet, so a long name stays on one line instead of wrapping to the stepper's width.
    <div key={key} className={styles.field} style={{ ["--number-field-width" as string]: "100%" }}>
      <NumberField
        id={`limit-${key}`}
        label={title}
        min={0}
        step={1}
        value={draftNumber(draft[key]) ?? undefined}
        description={errors[key] ? undefined : hint}
        onValueChange={(value) => setDraft((d) => (draftNumber(d[key]) === value ? d : { ...d, [key]: numberDraft(value) }))}
      />
      {errors[key] && (
        <p role="alert" className={styles.problem}>
          {errors[key]}
        </p>
      )}
    </div>
  )

  return (
    <>
      <div className={styles.sections}>
        <div className={styles.group}>
          {MAIN_LIMITS.map(amount)}
          <div className={styles.field}>
            <span className={styles.fieldLabel}>After a restart</span>
            <SegmentedControl
              label="After a restart"
              value={draft.recovery_preference}
              onValueChange={(next) => setDraft((d) => ({ ...d, recovery_preference: next as RecoveryPreference }))}
              options={(["manual", "automatic"] as const).map((p) => ({ value: p, label: RECOVERY_TITLE[p] }))}
            />
            <p className={styles.hint}>{RECOVERY_HINT[draft.recovery_preference]}</p>
          </div>
        </div>
        <details className={styles.more} open={more || moreHeld} onToggle={(e) => setMore(e.currentTarget.open)}>
          <summary onClick={(e) => moreHeld && e.preventDefault()}>
            <ArrowRight01Icon width={16} height={16} />
            More limits
          </summary>
          <div className={styles.sections}>
            <div role="group" aria-labelledby="limits-position" className={styles.group}>
              <span id="limits-position" className={styles.groupTitle}>
                Position limits
              </span>
              {MORE_POSITION_LIMITS.map(amount)}
            </div>
            <div role="group" aria-labelledby="limits-timing" className={styles.group}>
              <span id="limits-timing" className={styles.groupTitle}>
                Timing
              </span>
              {TIMING_LIMITS.map(count)}
            </div>
            <div role="group" aria-labelledby="limits-behavior" className={styles.group}>
              <span id="limits-behavior" className={styles.groupTitle}>
                Behavior
              </span>
              {BEHAVIORS.map((f) => (
                <div key={f.key} className={styles.switchRow}>
                  <div>
                    <span id={`behavior-${f.key}`} className={styles.switchTitle}>
                      {f.title}
                    </span>
                    <p id={`behavior-${f.key}-hint`} className={styles.hint}>
                      {f.hint}
                    </p>
                  </div>
                  <Switch aria-labelledby={`behavior-${f.key}`} aria-describedby={`behavior-${f.key}-hint`} checked={draft[f.key]} onCheckedChange={(on) => setDraft((d) => setFlag(d, f.key, on))} />
                </div>
              ))}
              <p className={styles.hint}>Only shares CopyTrading bought are ever sold. Your own shares are never touched.</p>
            </div>
          </div>
        </details>
        {error && (
          <p role="alert" className={styles.problem}>
            {error}
          </p>
        )}
      </div>
      <div className={styles.footer}>
        <Button type="button" variant="secondary" disabled={saving} onClick={() => onClose(false)}>
          Cancel
        </Button>
        {/* Primary only once there is something to save: a disabled primary is the brightest thing in a dark footer. */}
        <Button type="button" variant={canSave ? "primary" : "secondary"} loading={saving} disabled={!canSave} onClick={save}>
          Save limits
        </Button>
      </div>
    </>
  )
}

/**
 * The account's limits: the four dollar limits and what happens after a restart, then every other limit under More limits. Saving gives copying the new limits
 * at once (after the main process lists each change for the owner) and saves them in the setup.
 */
export function LimitsSheet({ accountId, onClose }: { accountId: string; onClose: (saved: boolean) => void }) {
  const setup = useResult(() => window.copytrading.read.getSetup(), accountId)
  const policy = setup.status === "ready" ? setup.data?.configuration.accounts.find((a) => a.id === accountId)?.policy : undefined
  return (
    <Drawer open onOpenChange={(open) => !open && onClose(false)}>
      <DrawerContent title={`Limits for ${accountId}`} description="Changes apply from the next order." className={styles.sheet}>
        {setup.status === "loading" && <Skeleton label="Loading limits" lines={6} />}
        {setup.status === "error" && <RegionNote title="The saved setup did not load" message={setup.error} onRetry={setup.retry} />}
        {setup.status === "ready" && !policy && <EmptyState title="No saved limits for this account" description="Save the account in Connections first." />}
        {setup.status === "ready" && setup.data && policy && <Form setup={setup.data} accountId={accountId} policy={policy} onClose={onClose} />}
      </DrawerContent>
    </Drawer>
  )
}
