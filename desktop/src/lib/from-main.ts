// Pictures and logos come from the app itself: over its own schemes in the Mac window, over the paired connection on the phone.
export const onPhone = () => window.location.protocol === "https:"

export const pictureUrl = (evidenceId: string) => (onPhone() ? `/picture/${evidenceId}` : `ct-picture://${evidenceId}`)
export const logoUrl = (symbol: string) => (onPhone() ? `/logo/${encodeURIComponent(symbol)}` : `ct-logo://${symbol}`)
