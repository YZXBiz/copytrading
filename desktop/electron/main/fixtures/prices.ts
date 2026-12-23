/** What each stock in the sample data trades at now: near the calls that name it, so a call's price and today's read as they would. */
const PRICES: Record<string, number> = { SOXL: 65.64, SOXS: 59.34, CIFR: 8.12, TSLA: 412.36, SOFI: 24.71, AMD: 169.14, NVDA: 189.32, AEHR: 60.88, RIOT: 14.96, TQQQ: 50.72, IREN: 41.36, MU: 183.9 }

export const priceNow = (symbol: string) => PRICES[symbol] ?? 40.43
