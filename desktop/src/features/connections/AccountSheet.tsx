import { useState } from "react"
import { BankIcon } from "@/components/icons/BankIcon"
import { Alert } from "@/components/arc/alert/alert"
import { Button } from "@/components/arc/button/button"
import { ConnectionCheck } from "./ConnectionCheck"
import { ChoiceField } from "./ChoiceField"
import { EditorSheet } from "./EditorSheet"
import { NumberInput } from "./NumberInput"
import { SwitchField } from "./SwitchField"
import { TextField } from "./TextField"
import { BEHAVIORS, POSITION_LIMITS, RECOVERY_HINT, RECOVERY_TITLE, TIMING_LIMITS, draftFromPolicy, limitErrors, setFlag } from "@/features/account/limits"
import { accountNameProblem } from "./draft"
import { applyLimits, editAccount, editPolicy, isCopying, keysOf, removeAccount, useSetup } from "./setup-store"
import { accountSubject, same } from "./state"
import styles from "./connections.module.css"

/** One broker account: its name, paper or live, its Alpaca keys, and the limits every order into it must stay inside. */
export function AccountSheet({ uid, onClose }: { uid: string; onClose: () => void }) {
  const s = useSetup()
  const account = s.draft.accounts.find((a) => a.uid === uid)
  const [confirmsRemove, setConfirmsRemove] = useState(false)
  const [applying, setApplying] = useState(false)
  const [applyError, setApplyError] = useState<string | null>(null)
  if (!account) return null
  const name = account.name.trim()
  const subject = accountSubject(name)
  const copying = isCopying(s)
  const savedKeys = Boolean(keysOf(s)?.brokers[name])
  const savedPolicy = s.load.status === "ready" ? s.load.data.saved?.configuration.accounts.find((a) => a.id === name)?.policy : undefined
  const nameProblem = name || account.name ? accountNameProblem(account.name) : null
  // The Edit limits sheet's own checks, so both editors refuse the same values.
  const limitProblems = limitErrors(draftFromPolicy(account.policy))

  const apply = async () => {
    setApplying(true)
    setApplyError(await applyLimits(uid))
    setApplying(false)
  }

  return (
    <EditorSheet
      title={name || "New account"}
      description={account.environment === "live" ? "Live: real orders, real money" : "Paper: pretend money, real prices"}
      onClose={onClose}
      footer={
        <>
          <Button size="sm" type="button" variant="ghost" onClick={() => setConfirmsRemove(true)}>
            <span className={styles.dangerText}>Remove account</span>
          </Button>
          <div className={styles.footerEnd}>
            {copying && (
              <Button size="sm" type="button" variant="secondary" loading={applying} disabled={!savedPolicy || same(savedPolicy, account.policy) || Object.keys(limitProblems).length > 0} onClick={() => void apply()}>
                Apply limits now
              </Button>
            )}
            <Button size="sm" type="button" onClick={onClose}>
              Done
            </Button>
          </div>
        </>
      }
    >
      {confirmsRemove && (
        <Alert tone="warning" title={`Remove ${name || "this account"}?`}>
          Its guru stops being copied once you start copying with this change. Shares in it stay with Alpaca.
          <div className={styles.footerEnd} style={{ marginTop: 8 }}>
            <Button type="button" size="sm" variant="secondary" onClick={() => setConfirmsRemove(false)}>
              Keep
            </Button>
            <Button
              type="button"
              size="sm"
              variant="danger"
              onClick={() => {
                onClose()
                removeAccount(uid)
              }}
            >
              Remove account
            </Button>
          </div>
        </Alert>
      )}
      {copying && (
        <Alert tone="info" title="Copying is running">
          Apply limits now changes only this account’s limits, from the next order. Any other change is applied from the bar below, which restarts copying for a few seconds.
        </Alert>
      )}
      <div className={styles.fields}>
        <TextField label="Name" hint="Letters, digits, “-” and “_”." error={nameProblem} value={account.name} onChange={(value) => editAccount(uid, (a) => ({ ...a, name: value }))} placeholder="e.g. primary" />
        <ChoiceField
          label="Account type"
          value={account.environment}
          choices={[
            { value: "paper", label: "Paper" },
            { value: "live", label: "Live" },
          ]}
          onChange={(environment) => editAccount(uid, (a) => ({ ...a, environment }))}
        />
        {account.environment === "live" && <Alert tone="warning" title="Live accounts place real orders with real money." />}
      </div>

      <fieldset className={styles.fieldset}>
        <legend>Alpaca keys</legend>
        <TextField
          label="API key"
          hint={savedKeys ? "Kept encrypted on this Mac. Leave blank to keep the saved keys." : "Kept encrypted on this Mac, never in the setup file."}
          value={account.key}
          onChange={(key) => editAccount(uid, (a) => ({ ...a, key }))}
          type="password"
          placeholder={savedKeys ? "Saved" : "Required"}
        />
        <TextField label="API secret" value={account.secret} onChange={(secret) => editAccount(uid, (a) => ({ ...a, secret }))} type="password" placeholder={savedKeys ? "Saved" : "Required"} />
      </fieldset>

      <ConnectionCheck subject={subject} name={name || "Alpaca"} icon={BankIcon} description="Reads the account with these keys." />

      <fieldset className={styles.fieldset}>
        <legend>Position limits</legend>
        {/* Typed text is kept exactly as typed: a stepper would round it to its step. */}
        {POSITION_LIMITS.map(({ key, title, hint }) => (
          <TextField
            key={key}
            label={key.endsWith("_usd") ? `${title} ($)` : title}
            hint={hint}
            error={limitProblems[key]}
            value={account.policy[key]}
            onChange={(value) => editPolicy(uid, { [key]: value })}
            inputMode="decimal"
          />
        ))}
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>Timing</legend>
        {TIMING_LIMITS.map(({ key, title, hint }) => (
          <NumberInput key={key} label={title} hint={hint} value={account.policy[key]} onChange={(value) => editPolicy(uid, { [key]: value })} />
        ))}
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>Behavior</legend>
        <div className={styles.switches}>
          {BEHAVIORS.map(({ key, title, hint }) => (
            <SwitchField key={key} title={title} hint={hint} checked={account.policy[key] === true} onChange={(on) => editPolicy(uid, setFlag(account.policy, key, on))} />
          ))}
        </div>
        <ChoiceField
          label="After a restart"
          hint={RECOVERY_HINT[account.policy.recovery_preference]}
          value={account.policy.recovery_preference}
          choices={(["manual", "automatic"] as const).map((value) => ({ value, label: RECOVERY_TITLE[value] }))}
          onChange={(recovery_preference) => editPolicy(uid, { recovery_preference })}
        />
        <p className={styles.note}>Only shares CopyTrading bought are ever sold. Your own shares are never touched.</p>
      </fieldset>
      {applyError && (
        <Alert tone="danger" title="Limits not applied">
          {applyError}
        </Alert>
      )}
    </EditorSheet>
  )
}
