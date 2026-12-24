# Changelog

User-visible changes for each release are recorded here. Every GitHub release's notes come from its section. See [releases](docs/releases.md) for how a release is cut and [validation](docs/validation.md) for what is and is not proven.

## 0.1.0-beta.22 — developer preview

The guru's words, without the wrapping.

- **Posts that arrive in a card read like any other.** Many relays put what a guru said in a card. Those lines still began with the guru's name in beta.21, and the open call drew the card around the words. Now you see only what they said.
- **An account's day total no longer says which money it is.** The top of the page already does.

## 0.1.0-beta.21 — developer preview

A calmer, fuller window on your Mac, in light and dark.

- **One sidebar for everything.** Your accounts with what they are worth, the stocks in the one you are looking at, your gurus with what their sales made, and whether copying is on, on every page. It replaces the tabs, the icon strip and the lists that changed from page to page. Hide it with one press; in a small window it folds to icons by itself.
- **Calls you can read.** The guru's words fill the line. The name a relay puts before each stock post is gone, and so is a mark on every line that said nothing.
- **A few sales look like a few sales.** Until a guru has sold on more than five days, each day is a bar with its amount, not a line drawn between two points. The iPhone does the same.
- **The call opens when it matters.** A call that starts to wait opens beside the page by itself; otherwise the page has the whole window until you press one. Its notification opens that very call.
- **An account's calls, all of them.** **All calls** under an account's latest day lists every call copied into it. The list beside Calls that picked an account or a guru is gone; a guru's page has all of theirs.
- **A light theme with depth.** Whiter pages, cleaner edges, and gains and losses that are easier to read.
- **Your real account opens first.** With both a real and a paper account, the app now opens on the real one, on your Mac and your iPhone, and lists it first. A guru copied into both shows what they made with real money first.

## 0.1.0-beta.20 — developer preview

Sell a stock from your iPhone in one sheet, and clearer pages on both.

- **Sell from your iPhone.** Swipe a stock left on Home, or open it, and press Sell. One sheet has a quarter, half, three quarters or all, what it brings, what you made or lost on it, and your Mac's own question word for word. Slide to sell, and the sheet tells you when it is sold.
- **A dropped connection can't sell twice.** If the answer is lost after you slide, the sheet says so and checks on that same sale. If it is lost before, nothing was sent.
- **Gurus as cards.** Each guru shows what their sales made and the line of how it got there, on your Mac and your iPhone.
- **Lines and limits you can read at a glance.** Your balance line is green or red like the figure above it, what you have used of each limit has a small bar, and the stocks on your iPhone show how their price moved.
- **The latest calls where you are.** An account's page and the Gurus page end with the calls that wait and the latest day's. Search on your iPhone starts with them.
- **Figures stay on screen while they are read again,** so a page no longer blinks when an order fills.

## 0.1.0-beta.19 — developer preview

A steadier line between your iPhone and your Mac.

- **Short drops go unnoticed.** Unlocking your iPhone, leaving Wi-Fi, or a few seconds without the Mac no longer show "Mac not reachable". The app tries again by itself and only says so when the Mac has really been gone for a while.
- **The icon always opens the app.** If your Mac doesn't answer, you see "Connecting to your Mac" instead of a browser error, and it carries on as soon as the Mac is back.
- **Your Mac stays awake.** While copying or Phone is on, CopyTrading keeps your Mac from sleeping. Plugged in, that includes a closed lid; on battery, a closed lid still puts it to sleep.
- **Orders still go out once.** The app checks that your Mac is there before it sends an order, and never sends one twice by itself.

## 0.1.0-beta.18 — developer preview

CopyTrading on your iPhone.

- **Your iPhone, your Mac.** Turn on **Settings > Phone**, scan the code with your iPhone, and add CopyTrading to your Home Screen. You see your balance, your stocks, and the calls that wait, and you can copy a call, skip it, sell, pause, and start copying. Copying itself keeps running on your Mac.
- **Pages made for a phone.** One big number, the call that needs you, and one button that says exactly what it does. Placing an order takes a slide, so a stray tap can't trade.
- **Only your phone.** It connects over your own Tailscale network (free), to the one iPhone you pair with a code. There is no server of ours in between, and your keys never leave the Mac. The phone can't change your setup, limits, or keys.
- **Good to know.** The Mac has to be awake. If it isn't, the phone says "Mac not reachable" and keeps the last figures. It doesn't alert you to new calls yet.

## 0.1.0-beta.17 — developer preview

A new look, built around the calls, and stops that reach your broker sooner.

- **Calls.** Activity is now **Calls**: every post by day, with the ones waiting for you on top. Open one and it reads as a conversation beside any page: the guru's post, the price around it, what each account did, and your answer. J and K walk the calls, C answers, S skips with Undo.
- **A button that says exactly what it does.** "Sell 0.94 shares at $41.20", "Buy $253.33 of SOXL at $45.80". macOS still asks you to confirm before anything goes out.
- **Pick how much when the post doesn't say.** A post that says to sell without a size used to open an empty form. It now offers 10%, 25%, Half and All, with nothing picked for you.
- **A lost reply can't become a second order.** If the engine's answer to an order never arrives, pressing the button again sends that same order, and it is only ever placed once.
- **One frame for every page.** Tabs across the top, icons, a list, the page, and a side panel you can drag wider. ⌘1 to ⌘4 now open Accounts, Calls, Gurus and Connections. Accounts, stocks, gurus and Settings share the same rows and charts, in dark and light.
- **A new logo**, in the Dock and the menu bar: the guru's call and your copy.
- **What moved.** The limit meters are one line under the balance. The day picker and the Feed/Table switch are gone: the list is by day, and ⌘K searches it.
- **A posted stop reaches Alpaca within seconds of its buy filling.** When a post gave a buy and its stop together, the stop could follow up to 30 seconds later.
- **Signing in to Discord can't hang without saying so.** If Discord left one request unanswered, the app could look connected and copy nothing until the next sign-in. We have not seen this happen.
- **Less work at rest.** Looking for new posts no longer goes through your whole history, and the dot beside Copying pulses twice, then rests.

## 0.1.0-beta.16 — developer preview

Nine fixes to copying and selling. If you copy into a real account, please update.

- **Sells go out when an account owes its broker.** With cash below zero and a buy waiting, no sell on that account was sent until the buy expired. The buy is now skipped for lack of cash and sells go out at once.
- **A stop no longer freezes an account whose buys are paused or off.** One post with a stop made that account stop copying altogether, sells included, and a restart did not bring it back. The stop is now followed like any other. An account that was already stuck recovers when the app opens.
- **One post can no longer stop copying.** A post whose trade was described in a very long sentence, a buy of more than $100,000 stated in dollars, or an empty answer from the model service stopped copying in every account, and again after a restart. Such a trade is now copied within your limits, and a post that can't be read waits for you.
- **One failed request no longer stops copying.** Selling shares from the account page while Alpaca could not be reached ended the engine, and copying in every account with it. So could opening a guru's page on a very busy Mac, or an agent asking for an impossibly small limit. The app now says what could not be done, and copying goes on.
- **A sale that went out is always reported as sent.** If copying paused at the moment an order was on its way, the app could say a filled sale might not have been sent, and selling again sold the shares twice.
- **Two old records for one Alpaca account no longer block every account.** Versions before beta.8 could leave them behind when an account was renamed. The one under the account's name is used; if neither is, only that account waits, and the app says to delete the one you don't need in **Settings → Old records**.
- **A Finder file in the data folder is ignored.** Opening the accounts folder in Finder left a hidden file there, and after that no changed setup would start and no backup could be made.
- **A broken picture link no longer loses a post.** A Discord post whose embedded picture had a malformed address was not saved, and copying stopped at it again after every restart. The post is now copied without the picture. We have not seen this happen.

## 0.1.0-beta.15 — developer preview

Far less CPU while nothing is happening.

- **Copying idles quietly.** The app checks for new posts every two seconds, and each check used to copy and search every account's whole history, even when nothing had changed. It now answers from memory until something does. On an account with a long history, a minute of idle checks went from 7.6 seconds of CPU to 0.3.
- **The open window rests too.** The dot beside Copying pulses only while the window is in front. It used to redraw the window for every frame, even behind other apps.
- **Less kept in memory.** Only the latest version of an account's saved record is kept, instead of up to eight.

## 0.1.0-beta.14 — developer preview

The guru's stops are followed unless you turn them off, returns for the range you pick, and colours you can read.

- **Stops are followed unless you turn them off.** "Follow the guru's stops" is on for new accounts. **If you are updating, it is turned on once for every account you already have**: a stop the guru posts then places a day stop order, regular hours only, for the shares CopyTrading bought. To go back, turn it off under **Edit limits → More limits**; it stays off through later updates.
- **A stop for part of a position waits for you.** A post such as "跌破135出10%的保护" sets a stop on a tenth of the position. It used to be read as a stop on all of it; now nothing is placed and the post says "The stop is for only part of the position".
- **The return for the range you pick.** Under the balance, 1W, 1M, 3M and 1Y show the change over that range in dollars and percent; 1D shows today's. The chart now ends at the live balance, so its last point and the headline agree.
- **Readable colours in both themes.** Muted text, gains in green, cautions in amber, and the words in status badges all meet 4.5:1 contrast in light and dark. Connect and Check again in setup are readable in dark mode too.
- **Tidier text.** Lines of text sit on whole pixels, posts read with taller lines, and the figures under a post (such as "Waited 60 seconds") stay under their labels.
- **Fixed:** "The model service isn't answering" appeared, and the model was marked not ready, after the model had answered and only one reading was refused. That alert is now only for a service that does not answer.

## 0.1.0-beta.13 — developer preview

Copying that comes back by itself, a screen that says when it is off, one set of words for every button, and older setups carried over.

- **Copying comes back by itself.** After a reboot, a crash or a quit, copying starts again at launch when it was on before. The app can open at login and restarts its engine after a crash. A live account set to **Carry on by itself** resumes too; one set to **Wait for me** still waits, and the update dialog names it before you agree. An account whose buys you paused stays paused.
- **Copying off is said on every page.** A line above every page says copying is off and since when, with **Start copying**; a problem that stopped it gets the same line with a link to where it is fixed. **Pause all** is in the top bar, the menu bar reads "Paused", and ⌥⌘P pauses or starts with the same confirmation as the buttons.
- **Activity leads with the day in money.** "Bought $1,240.00 in 3 orders, sold $610.00 in 1 order", and how many calls wait for you, with a link to the first one. When real and paper accounts both traded that day, each is totalled on its own.
- **What waits for you comes first.** The account page opens on the waiting queue. A post's details have **Copy** and **Skip**. Settings shows a count while an agent request waits for your answer. A call you skipped no longer counts as waiting in Activity.
- **Pause buys, Resume buys.** The account button is named for what it does, and its confirmation says sells still follow the guru. **Edit limits** opens on the four dollar limits and **After a restart**; the rest is under **More limits**.
- **Every order confirmation says paper or real money.** The dialog for a sale, a reviewed order or an agent's order ends with "This places a paper order." or "This places a real order with real money."
- **One guru into several accounts.** A guru can copy into more than one account, each sized by its own limits.
- **Older setups carry over.** A setup saved by an earlier version is upgraded when the app opens instead of being refused. If it cannot be carried over, the app says why and leaves the file as it was.
- **Alerts when a call starts waiting.** One macOS notification per call, in the account page's words; clicking it opens the account. Telegram alerts can be set up in Connections (optional).
- **Alpaca's reason on a refused order.** A refused order shows what Alpaca said (not enough buying power, an asset that can't be traded) instead of only "HTTP 403".
- **Plainer words and labels.** Holdings say "Value" and "since bought"; the account card, the limits sheet and the confirmations use one set of limit names; limit usage is a plain bar; Getting Started's buttons are named for their steps; Connections says "Check again" on a row that already passed; the backup screens are in plain words; the assistant uses the app's words and has **Ask again** when an answer does not arrive. A **Help** menu opens the guide and the issue tracker.
- **One set of words.** **Pause all** and **Start copying** stop and start everything; **Pause buys** and **Resume buys** are for one account. The menu bar, search, the footer, alerts, the Assistant and the reasons a call was skipped all use them, and the same limit names as **Edit limits**.
- **Activity is one day at a time.** Arrows step to the day before and after. The four count tiles, the 30-day chart and the outcome flow chart are gone; the day's sentence and its posts are the page. A post's steps are a plain list with times, and a stop resting at Alpaca reads "Stop placed".
- **The same five tabs for posts everywhere.** All, Waiting, Traded, Skipped and Ignored on Activity, the account page and a guru's page. A call you skipped has **Bring back** until it expires.
- **A paused account says why.** The alert names the account, since when and why, and opens it. Rejected keys get **Update keys**, which opens that account in Connections. If copying could not start again at launch, the line above the page says why, and a reminder comes once a day while it stays paused.
- **Guru pages in plain figures.** "Made so far" and "Held now" for one account at a time, and **Stop copying this guru** opens their sheet in Connections.
- **Copying a call yourself.** Sell sizes are a quarter, half, three quarters and all, with the guru's own share preselected. A price far from the market is flagged before you send.
- **Fixed:** a dollar or percent limit typed in **Edit limits** was rounded to the stepper's step, so $237 saved as $240 and 0.25% as 0.5%. What you type is what is saved.
- **Fixed:** approving a start request, and **Start copying** on an account page, did nothing after a restart.
- **Fixed:** a forwarding bot's late batch was dated by when Discord got it, so old buys were copied as fresh. Posts are dated by the guru's own time.
- **Fixed:** a ticker spelled letter by letter ("t q q q") was refused; a late post of only buys stayed pending forever instead of being skipped.
- **Fixed:** an update offer with no window open could freeze the menu bar, alerts and the `copytrading` command until someone clicked it.
- **Fixed:** sidebar labels and long record IDs clipped; after skipping the last waiting call, the Undo countdown never ran out, so the skip never took.

## 0.1.0-beta.12 — developer preview

Faster screens, waiting calls answered one at a time, and a summary of what came in while you were away.

- **Faster everywhere.** Activity reads only the channels your setup follows (on one Mac, 2 pages instead of 19 to open the month), and each account's saved record is read once instead of on every screen refresh: accounts, guru pages and the account feed answer in tens of milliseconds instead of hundreds.
- **Waiting calls, one at a time.** The calls waiting for you open as a queue on the account page: the post, what it means, why it waits and until when. Copy opens the same review as before; Skip takes it off the list with a 10-second Undo. Keys: J/K or arrows move, C copies, S skips. Skip all sits beside the count.
- **Since you last looked.** Activity and the account page open with what came in since you last looked: calls waiting for you, trades copied and filled, skips and why. Each row opens its post; Dismiss clears it.
- **How posts ended, as a flow.** Activity's outcome chart shows all posts flowing into Traded, Waiting, Skipped and Ignored, with each guru's share.
- **A post's steps.** A post's details end with each step in order: the reader's decision, then the order at the broker, its fill, cancel, skip or stop.
- **Agent requests in one card**, with who asked, what changes, when it expires, and Approve or Reject.
- **Connections as status rows** for Discord, the reader and each broker account, with Connect shown as steps. Every Connect still checks its service before anything is saved.
- **The Assistant docks beside the screen**, with suggested questions as cards; the page reflows beside it.
- **Fixed:** the sidebar's selected item could paint over a label (the "Settings" text overlap).

## 0.1.0-beta.11 — developer preview

Follow the guru's stops if you choose to, Activity totals you can trust, and a missed buy caught.

- **Follow the guru's stops (off by default).** Turn on **Follow the guru's stops** in an account's limits, and when the guru posts a stop ("跌破50.95出剩下的保护", "止损放38.4"), CopyTrading places a stop order at Alpaca for the shares it bought on that buy, never your own. A copied sell shrinks the stop or ends it, a newer stop replaces it, and a stop that fills is recorded as a sell from that buy. Alpaca triggers stops in regular hours only, so there is no protection overnight or on weekends. With the setting off, a stop post is skipped as "Following the guru's stops is off" instead of waiting for a Copy that would have sold at once.
- **Stops on the screen.** An active stop shows as "Stop $44.50" on the holding and the stock page; a stop post reads "Stop TQQQ at $50.95" in Activity and on the account page.
- **Activity counts only the channels you follow.** Posts from channels outside your setup no longer inflate Posts and Traded, and reopening Activity keeps what it already read instead of counting again.
- **Fixed:** a buy reported as already done near a reference price ("在…附近加了") was read as a plan and not copied. It is now copied as a trade.

## 0.1.0-beta.10 — developer preview

Every screen redrawn on one calmer design, a page for each stock, and Activity no longer flashes while it loads.

- **One design across the app.** Accounts, Activity, gurus, Settings, Connections, Getting Started and the Assistant share the same type, spacing, cards and controls, in dark (the default) and light.
- **A page for each stock.** Press any ticker, in a holding, a post, a guru's best or worst call, or a post's details, to open its page: daily candles with volume and 20- and 50-day averages for 1M, 6M or 1Y, your lots in that stock, and the guru's calls on it. Sell works from there with the same confirmation as before.
- **A new sidebar and ⌘K.** The sidebar collapses to a rail (⌘B) and keeps your accounts with their balances, Gurus, Activity, Settings and the copying status. ⌘K searches pages, accounts, gurus, posts and actions.
- **Edit Limits and the other account sheets** open in a side drawer with the same checks and the same confirmation before saving.
- **Settings at narrow widths.** The setup bar fits its content and no longer covers the last section.
- **Fixed:** Activity's charts flashed between a loading state and partial data while older posts loaded, and the donut and lines redrew each time. They now wait for the whole month and draw once.

## 0.1.0-beta.9 — developer preview

Polish on the new app: one icon set, motion that settles quickly, a calendar and steppers where you type, and gurus compared side by side.

- **Gurus compared side by side.** With two or more gurus, Gurus is a table: the accounts each copies into, whether it's copying, posts today with traded and waiting counts, win rate, realized profit with its trend, and open profit, sorted by realized profit. With one guru, Gurus still opens their page.
- **One icon set across the app.** Every icon now comes from one duotone set; Start and Stop Copying and the Assistant button animate on hover.
- **Figures roll to new values.** Balances, stats and prices roll digit by digit on a short spring; a screen opens with its figures in place, and Reduce Motion shows them at once.
- **Selections slide.** The balance range, the Activity and guru filters, and a new Positions sort (Value, Gain, A–Z) move one highlight between options.
- **Fills stack.** Several fills at once stack as notices that spread when you hover and wait while you read.
- **Stat cards draw their line once.** Activity and guru cards draw their trend when the screen opens and stay still after that.
- **A calendar for Activity's day.** Pick any past day; a future day becomes today.
- **Steppers in Edit Limits.** Dollar, percent and count fields step up and down or drag to adjust; saving still asks first.

## 0.1.0-beta.8 — developer preview

**A new CopyTrading.** The app is rebuilt from the ground up: the same engine, trading rules, setup, and history, in a faster, clearer desktop app with a dark trading-desk look. Your setup, accounts, and records carry over; on first launch it copies your saved keys from the old app once, so macOS asks whether CopyTrading may read them (choose **Always Allow**).

- **An account page that reads at a glance.** Balance and today's change, cash, buying power, what CopyTrading invested, and the calls waiting for you sit in one band; the balance chart sits beside the account's limits and holdings, and the guru's posts and waiting calls are one searchable table below. Held prices update every few seconds and each figure rolls to its new value.
- **Each guru's results.** A guru's page shows posts today, the win rate of the trades copied from them, realized and open profit, realized profit by day against break-even, and their best and worst call. With one guru, **Gurus** opens their page directly.
- **Activity at a glance.** The day's posts, trades, waiting calls, and skips with hourly trends, posts per day by outcome, outcome mix, and every post in one table you can search and filter, with what came of it in each account.
- **Calls that need you, handled in one place.** Copy or Skip each waiting call, or **Skip all** with one Undo.
- **Company logos and price trends.** Holdings, waiting calls, and posts show the company's logo, and each holding a one-day price line.
- **A native window.** No title bar, the window controls inside a translucent sidebar, dark by default with Light and System in Settings, and a new app icon.
- **A menu bar readout.** Your balance and today's change with a status dot; its menu shows the last copied trade and the calls waiting, and pauses or starts copying.
- **Fewer places to look.** The sidebar keeps to your accounts, your gurus, and Activity. Connections and old account records live in Settings; Getting Started steps aside once setup is done. ⌘K finds pages, accounts, gurus, posts, and actions; ⌘1 to ⌘4 and ⌘, open screens.
- **Every action says what it will do.** Placing an order, selling a lot, or starting copying asks in a native dialog that names the exact order, for example "Sell 2.052463 SOXS at $40.45 or better from zhap-account-2?".
- **No unlock step.** The app no longer asks for Touch ID; agent proposals are approved in the app.
- **English only.** The Chinese interface is removed.
- **Fixed:** the guru page no longer opens blank; Activity no longer redraws every few seconds; balance history and live prices load for an account that is paused; a status with a problem names the account and what to do.

Also in this release:

Setting up again finds what you had: an account by the Alpaca account its keys open, a guru by their channel.

- **The same keys under any name open the same account.** An account's record, which says which shares CopyTrading bought there, was found by the name in the setup. Setting up again with zhap-account-2's keys under the name "primary" opened primary's old record, which belongs to another Alpaca account, and copying didn't start. CopyTrading now asks Alpaca which account the keys open and uses that account's record whatever you call it; a record the name held for another Alpaca account moves aside as "primary-earlier". Two accounts in one setup with keys for the same Alpaca account now say so, by name: "main and spare use keys for the same Alpaca account."
- **A guru is their channel's.** Each guru had a made-up ID, so setting up again gave 赵哥 a new one and his page lost the day's posts and holdings, though his buys were still there to sell. A guru's ID now comes from their channel, so the same channel is the same guru in every setup, and posts and holdings read before are shown under them again. Each channel copies one guru; two gurus on one channel are named and refused.
- **赵哥's charts are kept and shown.** His relay links each chart from another site, so Discord serves its own copy of the picture, and CopyTrading refused that copy: all 9 of his chart posts since the last update showed no picture. Discord's copy is now fetched, pictures of up to 4 MB are kept (a screenshot is often 1–3 MB), and a kept picture's name no longer carries the address it was linked from.
- **An account busy placing an order no longer reads as stopped.** While zhap-account-2's worker handled a post, the account page said "Stopped · The account could not be reached" and a banner said the engine "did not answer before the request deadline", though copying never stopped. Each read the app makes waited on that busy worker, then queued behind it, and the app's reads piled up past its 10-second wait. While a read still waits on a busy account, the account now shows what it last said, and no further read queues behind it.
- **A picture the guru posts shows on his page.** 赵哥's charts arrive as a picture inside an embed, under only his name label, so his page showed an empty quote, “赵哥-股票：”. CopyTrading now keeps that picture with the post, as it does an attached file, and shows it in place of the quote and in the post. A post with neither words nor a kept picture reads "No message text". How the post is read and traded is unchanged.
- **A guru's page lists their posts however many others came since.** It picked them out of the 25 newest posts from every channel, so after a burst in another channel 赵哥's page said "No posts yet" over his 40 read posts. It now asks for his posts alone, newest first, with Show Older Posts below.
- **Selling a buy in two halves leaves nothing behind.** "出一半" then "出剩下一半" of a buy of 0.071093 shares sold 0.035546 twice, and a millionth of a share stayed in the account for good. A sell whose exact share would leave less than one step now sells all that is held.
- **A sell naming a buy the account doesn't hold no longer sells every share.** When a post such as "92.05出掉84.99的soxl" named a buy price none of the open buys had, the reader was asked to read the post again, and DeepSeek then dropped "84.99" on 7 of 12 tries. A sell naming no buy sells all of that stock, so on a live paper run it sold every SOXL share. The reader is no longer asked: the post's own buy price stands, and the sell waits for you, saying what came of that buy.
- **A sell the reader marks as a re-post of a buy is copied as the sell it is.** On live paper runs DeepSeek read "Sold all F at 11.65" as repeating the earlier "Bought F at 11.75" on both of its tries, and the sell waited for the owner. A sell is never a re-post of a buy, so that mark is now dropped without asking the reader again.
- **A sell held for its buy price says what came of that buy.** "86.2出掉83.35的soxl" waited with only "no buy at the guru's price". Its card now says why there is none: "The $83.35 buy on Oct 23 wasn't made. Your daily entry limit was reached.", or that the buy is already sold, never filled, or never reached this account.

The limits, the guru's size, and late posts now work the way you'd expect. Found by asking, rule by rule, what an owner would assume after setting up again.

- **A sell is never too old to copy.** A sell read late, after CopyTrading was stopped, restarting, or reconnecting to Discord, used to be dropped as too old, so you kept holding a stock the guru had left. It is now copied whenever it's read, from the shares CopyTrading bought for that guru; one read while the market is closed waits for it to open. Only buys have a maximum signal age, and its default is now 10 minutes. A buy skipped for its age says how late it was read.
- **Posts read back after a stop are reported once.** After CopyTrading was off, the posts of the last 24 hours are read back (older ones are kept, unread), and instead of a "Trade skipped" message for each, you get one: "Read 12 posts posted while CopyTrading was off: 2 sells copied, 9 buys too old to copy". Each skipped buy is still on its post's timeline.
- **A sell waiting for a price says so.** A sell with no fresh bid yet reads "Waiting for a price to sell at" and asks Alpaca again every 30 seconds, instead of every 2.
- **A late sell never sells a later buy.** A sell only takes from the buys the guru posted before it. If the guru sold on Monday while CopyTrading was stopped and bought again on Wednesday, Monday's sell, read afterwards, leaves Wednesday's shares and says so: "Not sold: zhap-account-2's SOXL was bought after this sell was posted (Wed 9:41 vs Mon 10:02)."
- **A sell waits until it sells.** A sell used to be cancelled after the order timeout like a buy, so on 23 October a SOXS sell at $53.66 or better was cancelled while the market sat above $53.66, and the shares stayed. A sell now keeps working at its lowest price until it fills, its shares are gone, or copying stops; only buys are cancelled for waiting. A sell Alpaca expires at the close says so: "Not sold by the close: the market stayed under your lowest price $11.88".
- **A sell's lowest price is under the guru's price.** "Maximum below signal price" is now **Lowest sell price (% under the guru's)**: the guru's sell price less that allowance, read late or not, so it sells whenever the market is at or above it. Its row reads "Lowest sell price $53.66 (1% under the guru's $54.20)" and "Market $53.85, above it", never "over your limit".
- **Nothing account-wide holds a sell.** A sell needs only its own stock's shares and price: no limit, valuation of another stock, entry count, or loss cap stops or trims it, and an order you placed yourself holds a sell only when it is on the same stock.
- **A resting sell no longer holds the stock's later calls.** A buy used to wait behind any open order on its stock, so behind a sell resting above the market it waited until it was too old, and a later sell cancelled the resting one. Now a buy goes out beside an open sell unless its price is at or above the sell's (Alpaca would refuse that as a wash trade), when it waits as before. A later sell leaves the resting one working and sells from what it hasn't taken: "sell half" then "sell half of the rest" sells a half and a quarter; a second "sell all" says "Already selling these shares". A sell cancels only the open buy it would have sold, at the price it names and posted before it, and leaves any other buy working.
- **An order's wait starts when Alpaca puts it on the market.** Alpaca can hold an order for seconds (24 s at the open on 23 October), and that used to count against a buy's timeout. Orders are also marked for extended hours only outside the regular session.
- **Limits cut a buy to the room left instead of skipping it.** With $900 of a $1,000 per-stock limit held, a $167 call buys $100 instead of nothing, and its row says which limit cut it. A buy is skipped only when less than $1 is left. The daily loss cap still stops buying outright.
- **Maximum per order is now Largest single buy.** No one buy spends more, even if the guru asks for more or the post is misread, and a call that gives no size buys that amount; before, it asked for the whole full position and was cut to it. Before CopyTrading checks a copy you place by hand, its button reads "Buy up to $250 of CCL", since your per-stock and total limits may cut it; once checked, it says the amount it will buy.
- **Your own shares don't count toward the limits.** The per-stock and total limits count only the shares CopyTrading bought, as selling already did. Shares you bought yourself no longer shrink or block a copy.
- **Each guru has its own full position.** The guru sheet has a Full position field; a 1/6 call buys a sixth of it. Left empty, it is saved as the account's maximum per stock, and keeps that amount if you change the maximum later; the sheet warns when it's above that maximum, which still caps every buy.

Updating keeps your setup, and copying is described the same way everywhere.

- **Updating never makes you set up again.** A setup saved by beta.5, beta.6 or beta.7 is carried over at launch, keys, accounts, gurus and limits included, instead of being deleted, and copying set to start on launch waits for it. Each guru saved before takes the ID its Discord channel gives it, so its posts and holdings stay on its page. A setup older than beta.5 is kept aside, never deleted, and the app says where.
- **What an account does after a restart is on its sheet.** "After a restart" (Wait for me, or Carry on by itself) sits with the account's limits in Connections and is saved with the setup, so a fresh setup or an import shows every choice that changes how the account trades. It used to live in the account's ⋯ menu and in the account's own records, which a re-setup didn't bring back. The setting you had is kept.
- **Copying is one of five words everywhere.** The sidebar, toolbar, Settings, menu bar, each account, notifications and the agent tools all say Copying, Sells only (you paused new buys; sells still go through), Paused (you stopped it), Stopped (a problem stopped it, and the line under it says which), or Not started. "Not copying", "Copying paused", "Copying with problems", "Off" and "Not set up yet" are gone, and an account waiting for its Start Copying after a restart reads Sells only, with why.

Everything Connections sets up can be set up from a terminal, by you or an agent you allow.

- **Set up CopyTrading from the command line.** `copytrading setup` reads and changes the whole setup without the window: `setup discord`, `setup model`, `setup account add|edit|remove` (keys, every limit, the extended-hours, overnight, copy-exits, and ask-before-orders switches, and After a restart: `--after-restart wait-for-me` or `carry-on`), `setup guru add|edit|remove` (each guru takes the ID their channel gives them, and each channel copies one guru), `setup alerts`, and `setup import FILE` in Import Setup's format or a setup CopyTrading saved, one from an earlier version upgraded the way launch upgrades it and one too old or too new refused by its version. Edits go into the same unsaved setup Connections shows, and `setup apply` runs Start Copying's checks, saves, starts copying that runs again with the change, and reports each check; a failure names the account or connection, what happened, and what to do. `setup show` lists everything, with keys only as saved, missing, or entered. Keys are read only from standard input or a file, never printed, and saved by the app in the Keychain; they never reach the engine. It needs **Read, pause, and ask for approval** and the new **Allow setup changes from the command line** in Agent Access, which is off by default and asks for Touch ID to turn on; `setup show` needs only reading. Running `setup apply` again is safe: the same setup is never saved or started twice, and an apply with no answer says its outcome is unknown and how to check. A paper setup applies at once; making an account live (renaming one included), saving keys for one, changing its limits or the gurus copying into it, or starting copying into one waits for your Touch ID in the app, and approving applies exactly the setup you were shown. While copying is paused, an apply saves the setup and leaves copying paused; `setup apply --start` also starts copying, a first setup included, so a whole setup needs no window (starting into a live account still waits for approval and Touch ID). A model's saved key is never sent to a new address, and the command refuses to send keys anywhere but the Mac app.
- **An account sheet saves only its own limits.** Closing one account's sheet saved every account's changed limits; it now saves that account's alone.
- An approved change the app makes now has five minutes, not two, to report before it reads as unconfirmed, since applying a setup can pause copying and ask for Touch ID.

## 0.1.0-beta.7 — developer preview

When copying doesn't start, it says which account, what happened, and what to do, and you can try again right away. Found while setting up again after beta.6.

- **A failed start names the account and the reason.** Copying that didn't start said only "The account could not be reached. Try again." whatever went wrong. It now says, for each account, what happened and what to do: its Alpaca keys are for a different Alpaca account than the one CopyTrading recorded under this name (use the name that account had before, or a new name), Alpaca didn't accept the keys, or Alpaca couldn't be reached. Discord, the model service, and CopyTrading's own data say the same way what stopped them.
- **Start Copying works again after a failed start.** A start that failed left Start Copying greyed out with no way to try again; it now reads "Ready to start".

## 0.1.0-beta.6 — developer preview

Every sheet and Settings page reads as one organized form, and the guru sheet loses two features the playbook made unnecessary. **After updating, set up again:** the saved setup changes format and is not carried over, so copying stays stopped until you re-enter your connections, accounts, and gurus in Connections.

- **Connections says "Saving and starting…" only while a start is under way.** A setup that was checked but not started read as if it were starting, and its buttons disappeared; the card now shows Start Copying until you press it.
- **Every sheet and Settings page is one organized form.** The guru and account editors, Sell, the trade review sheet, Connections panels, Recap, Setup Check, Import, agent requests, and every Settings page now group their rows the same way: a heading, a bordered group with a line between rows, the setting's name and one short line on the left, and its control on the right. Fields are one height in one style, two to four fixed choices (Paper or Live, Buy or Sell, how much to sell) are a segmented control, and long explanations are cut to a line. The guru sheet says where its calls go ("Copies channel 1517…9742 into zhap-account-2") or what it still needs, and shows what each kind of call buys in that account. Remove Guru… and Remove Account… ask before removing.
- **Try it on recent posts is gone from the guru sheet.** It read a guru's last 15 posts with your model to show what each would have done; the sheet no longer has it, and the engine no longer offers it.
- **Guru examples are gone.** The guru sheet no longer has Add Example, Learn from Channel no longer adds example posts, and Start Copying no longer reads examples or asks you to look over how they were read; the playbook alone says how a guru writes. A setup saved by an earlier version is set up again, keys included.

## 0.1.0-beta.5 — developer preview

Copying keeps going through restarts and updates, and every position shows what each of its buys cost. Found by checking a live paper account against Alpaca, order by order.

- **Copying comes back on its own after a restart or an update.** An update or a relaunch left copying paused until someone unlocked the window with Touch ID, so a guru's calls were missed for hours while nobody was at the Mac. When you chose to start copying on launch, an update relaunched it while copying, or the engine restarted, copying now resumes from the saved, paper-only setup without the window; Touch ID still guards what the window shows. A pause during trading hours (4 AM to 8 PM New York time) is told again every half hour.
- **A call posted while CopyTrading was away is still copied if it's recent enough.** Posts read back after a reconnect were dropped as history after a fixed two minutes, whatever the account's maximum signal age said. They now follow that setting, up to ten minutes.
- **A position lists every buy it holds, and costs only the shares still held.** When a guru bought a stock, sold half of that buy, then added more, the position showed only the first post ("2.78 of 3.674 shares bought at $90.13"), and priced the shares left at the average of every buy, sold ones included. Its loss read -$6.49 beside the broker's -$4.37, and the guru's page said "Holding $251 … $7.18". Each buy that still holds shares now has its own line, with its post, price, and gain, and the shares left are costed at the prices that bought them, so the numbers agree with the broker. The same cost now counts toward an account's stock limits.
- **Closing every buy of a whole-share stock leaves nothing behind.** For a stock that trades only in whole shares, a "sell half" across two buys left each a fraction of a share, so selling each buy by its price later left one share that no such sell could reach. Sales of whole shares now split in whole shares, the remainder from the oldest buy.
- **A stock held in two lots counts what both cost toward the limits.** The per-stock and total limits counted only the costlier lot.
- **A re-posted call trades once, however the model writes its fraction.** The repost checks compared fractions digit for digit, so when a second reading of the same post gave "1/6" as 0.16666666666666666 instead of the exact ratio, the re-post bought another sixth, or a recap of "sell a third" sold a second third. Fractions now count as the same within rounding.
- **Selling by hand and the Sell sheet know every buy in a position.** A sell typed by hand offered "the buy at $X" only for the post that opened the position, never a later add, and the Sell sheet named only that first post. Both now use every buy that still holds shares; a position of several buys reads "From Zhao’s 2 posts · Average cost $89.37", and VoiceOver counts its posts.
- **A position's story reads back to the buy that opened it.** "Start to finish" under a post read only the newest 25 account events, so an older buy could drop out and the Result counted a whole sale as profit.
- **Your own sales are yours.** A sale you made from a position was announced and recapped as the guru's, and while it rested or expired the guru's post read "Partly traded". A buy that filled part of its shares before it expired is now announced and recapped too.
- **A sell of shares CopyTrading never bought says so:** "CopyTrading holds none of these shares", not "These shares are no longer held".
- **The assistant sees only stocks an account holds,** with exposure in cents.

## 0.1.0-beta.4 — developer preview

A guru's page stops counting shares in accounts you removed from the setup.

- **A guru's holdings count only the accounts you copy into.** After an account was removed from the setup, its shares stayed at the broker and still showed on the guru's page ("Holding $722 in 3 stocks from these calls") although CopyTrading no longer tracks them, and the account the guru copies into held none. The line now counts only accounts in the setup.

## 0.1.0-beta.3 — developer preview

Three fixes to Start Copying, found while putting new Alpaca keys into a paper account.

- **An account's Start Copying uses the keys you just typed.** With new keys or other edits waiting in Connections, Start Copying on the account's page started the saved setup, so old keys failed their check ("zhap-account-2 failed its connection check") while Connections read Connected. It now checks the edits, saves them, and starts, as Connections' Start Copying does.
- **A connection that fails when copying starts says so on its row.** Start Copying on a saved setup ran every check, but Connections kept reading "Saved" for one that failed, so the reason ("Alpaca didn't accept these keys") was only under Review. The row now reads "Couldn't connect".
- **Start Copying works after a long look at Setup Check.** The check's go-ahead lasted two minutes, so reading the examples for longer and then pressing Start Copying failed with "The engine stopped while starting". Start Copying now checks the connections again when the check is more than 90 seconds old, then starts.

## 0.1.0-beta.2 — developer preview

Fixes from the first week of the beta: CopyTrading says when copying stopped, an update installs with a sheet open, and the window shows on every launch.

> **Updating from beta.1:** close any open guru, account, or setup sheet before you choose **Install and Relaunch**. Beta.1 can't quit while a sheet is open, so the update waits. From this release on, quitting closes the sheet itself.

- A ticker written right against its price, as in "14.1nfxl", is now read as the ticker instead of
  sending the post to review. Tickers of one or two letters still have to stand apart, so "10pm"
  never reads as PM.
- An example's message shows every line in a guru's settings, not only the first until the
  pointer passes over it.
- An example that does not match says why in one line, a buy with no fraction no longer reads
  "fraction none", and an account an example would not copy into says "Not copied".
- An app built from source shows the release it grew from in Settings, such as 0.1.0-beta.1+4,
  instead of a bare 0.1.0.
- **CopyTrading tells you when it comes back with copying stopped.** After a quit, a crash, or a Mac restart, copying waits for you to press Start Copying (and Touch ID), and nothing said so, so a relaunch could go unnoticed while posts were missed. If copying was on when CopyTrading last stopped, the window and the menu bar now say "Copying stopped when CopyTrading quit" with a Start Copying button, and one notification goes out in case the window is hidden. Stopping copying yourself doesn't trigger it, and copying still never starts on its own.
- **An account that stops is no longer silent.** On October 19 an account failed 30 minutes into a session and stayed failed for 45 minutes with nothing to say so. A cycle that fails for a reason other than Alpaca is now retried three times over about four minutes first, and an account that still stops says so with a notification ("Copying into zhap-account-2 stopped"), a **Stopped** word in the sidebar, a warning mark and count in the menu bar, and a message to your Telegram or Discord alert channel when one is set. Rejected keys still stop an account at once.
- When an error stops an account, the diagnostics journal records which error it was and the engine
  function it came from, so the cause survives a restart. The error's message is never kept.
- **CopyTrading always shows its window when it opens.** Started hidden (`open -j`, a login item set to Hide), or reopened while hidden by anything but a Dock click, it stayed out of sight with the Touch ID unlock behind it, and copying stayed stopped until you clicked the Dock icon. Now a launch, `open`, and a reopen all show the window. The red button still hides the app.
- A guru's example message, and the question box in the assistant, show every line you typed or pasted instead of dropping one until the pointer passes over it.
- CopyTrading reads the engine's output on threads of its own. It used to hold two of the threads every task in the app shares for as long as the engine ran, so on a machine with few cores the engine could exit without the app ever hearing about it.
- After the agent connection restarted, a `copytrading` CLI or MCP request could be answered by the connection it replaced, with that connection's settings. Each one now stops for good before another takes its place.
- **Quit and Install and Relaunch work while a sheet is open.** An open guru, account, or setup sheet made macOS refuse to quit CopyTrading, so an update never installed. Now quitting asks once whether to discard unsaved setup edits, then quits.

## 0.1.0-beta.1 — developer preview

The first beta. CopyTrading went through a full test pass in English and 简体中文: every trading flow on real Discord and Alpaca paper, every control, and every screen ([validation](docs/validation.md)). These are the fixes it led to. Start with a paper account; live trading is not yet qualified.

> **Updating from an alpha:** move CopyTrading to **Applications** before you install this update. An alpha kept in Desktop, Documents or Downloads quits to install and macOS stops the installer, so it doesn't reopen. From this beta on, CopyTrading refuses an update it can't install and says where to move it.

- **Removing an account no longer makes you sell first.** Setup Check refused to remove an account that still held shares CopyTrading had bought ("primary still holds GFS, NVDA, and WMT … Sell them from primary's page"), and also an account with entries halted or holdings to review. The shares now stay in your broker account and CopyTrading stops tracking them. Only an order still working or a post still being copied holds a removal back.
- **A guru's page says when an edit is not saved yet.** Done on a guru's sheet only changes the setup draft, so after moving Zhao to another account, Zhao's page still read "Copies into zhap-account-2" with nothing saying the change waited for **Apply Changes** in Connections. The page now says "Changed — not saved yet" (or "Removed — not saved yet") under the name, with **Review in Connections**, as an account's page already did.
- **An update never leaves CopyTrading quit.** Install and Relaunch on a copy in Desktop, Documents, Downloads, or iCloud Drive quit the app, then macOS stopped Sparkle's installer to ask for that folder, so nothing installed or reopened and copying stayed off (all night on October 14). In those folders the update now stops before quitting, and the banner says to move CopyTrading to Applications, with **Show in Finder**. Elsewhere, if an install fails after the app quits, CopyTrading opens again within two minutes and copying that was on starts again.
- **A closed lid no longer stops copying while the Mac is plugged in.** Keep this Mac awake held off only idle sleep, so closing a MacBook's lid slept the Mac and copying stopped until it was opened; the trading pass copied with the lid closed only because a separate `caffeinate -s` was running. It now also holds macOS's system-sleep claim, which keeps a plugged-in Mac awake with the lid closed. On battery, closing the lid still sleeps it.
- **An account busy placing orders still reads as copying.** A post with several calls keeps an account on the broker for a few seconds; a read of the account in that time showed it as **Off** in the sidebar, with "Copying into 1 of 2", although it was placing the orders. It now keeps saying Copying.
- **Copy by hand and Sell after 4 PM.** From 4 PM to 8 PM New York time the only free quote is 15 minutes late, so copying a waiting call by hand always ended in "The price quote was too old. Review again in a moment.", and selling a lot from an account's page failed the same way. The order's limit bounds what it pays, as for a copied call, so both now go ahead; the old ask is no longer shown as the market's price.
- **copytrading activity says the size a post asked for.** `copytrading activity` read "Bought $100 of $SOFI" as "buy SOFI", a sixth as 16.666…%, and a call refused as a repeat or with no shares to sell as "done". It now reads "buy $100.00 of SOFI", "buy 1/6 of T", and "done (call 1: duplicate)"; the contract's `understood_as` carries `usd_amount`.
- **A post with several dollar-sized buys is copied, not sent to you.** "Bought $2 of AAL at 12.46, $2 of NIO at 3.67, …" often waited for you with "The model's answer couldn't be read": the reader cited each size as "$2", which CopyTrading wanted as "$2 of". A cited amount the post states as a size now counts.
- **The copy sheet shows the shares the order buys.** In an account that buys up to a few percent above the price, the copy sheet counted shares at the guru's price ("≈ 9.944 shares at $25.14") while the order went out at its limit (9.846 shares at $25.39). It now counts them at the limit, as the checked order does.
- **A sell of everything after a sell of one buy is copied.** "Sold all $F at 12.30" a minute after "12.30出掉12.41的f" was dropped as a re-post, leaving the rest of F held; so was a buy of another dollar size at the same price. A re-post must now name the same buy and the same dollars (#149).
- **A copy that can't go names its order.** Copying by hand, a refused trade read "zhap-account-2 · trade 1"; it now reads "Sell T in zhap-account-2", and the confirm button says "Confirm 1 order" instead of "Confirm 1 order(s)" (#150).
- **A fill shows after its order.** A buy that filled within the check that placed it was recorded up to ten seconds before the order itself, so Activity and the account feed could list the fill first.
- **Copying a held call into one account works when another account can't take it.** A call you copied by hand into several accounts used to be refused everywhere ("This call isn't saved in every account you chose") when one of them was stopped or no longer held the call; each account that saved your copy now goes ahead.
- **Alerts never slow copying, and turning them on sends only news.** Alerts went out from the same loop that reads and copies posts, so a slow or unreachable Telegram or Discord webhook delayed every copy, and a failed alert was tried again every half second. Every alert from the time alerts were off also waited to be sent the moment you turned them on (about 2,900 in a few weeks of paper trading). Alerts now go out on their own, a failed one waits longer before each new try (up to five minutes), and an alert more than an hour old is skipped.
- **A sell is always allowed a floor above $0.** "Maximum below signal price" accepted 100%, which priced the copied sell at $0; the order failed before it reached Alpaca and the account stopped copying until CopyTrading restarted. The setting now takes anything under 100%.
- **Fewer calls to Alpaca.** Each check of an account asked Alpaca eleven times, the account balance again with every read of the holdings; at a check every two seconds that passed Alpaca's limit of 200 calls a minute. A check now asks four times.
- **Checking an account costs a tenth of the time.** Each check copied the account's whole record of posts and orders about nine times; with a few weeks of paper trading that was a third of a second of work every two seconds for each account. A check now takes about 30 ms.
- **A sale Alpaca refuses says so plainly.** A lot sale the broker refused showed Alpaca's own status word, or nothing; it now reads "The broker rejected the order", like a refused copy.
- **The account feed opens faster.** A page of an account's feed took about a tenth of a second with a few weeks of history, and longer as history grew; it now takes a few milliseconds.
- **Setup Check says which account still holds stocks.** Removing or renaming an account that still holds stocks CopyTrading bought now reads "primary still holds GFS, NVDA, and WMT that CopyTrading bought. Sell them from primary's page, or keep primary in the setup.", with **Open primary** and **Keep primary** beside it. Every removed account is listed once, even when a connection failed too, and the changes bar counts the checks that need attention. An account without Alpaca keys is listed once, under its own name, and check names match Connections (Discord, Interpreter, Alerts, the account's name), in Chinese too.
- **The copy sheet shows the order it sends.** Copying a call into an account with a max per order now says the dollars the order really spends: a $1,000 full position in an account with a $250 max reads "Buy $250 of CCL", not "Buy $1,000". How much merges the sizes the max makes the same ("⅙ $166.66   ¼ or more $250") under one line, "Bigger sizes stop at your $250 max per order." The confirmation and the checked result show the engine's planned dollars, shares, and limit.
- **A post's price is the price.** When a post names a price ("if CCL drops to 23.39 I'll buy"), the copy is a limit at that price; the sheet never starts on the market above it. Price reads on one line: the guru's price, Market with its quote time and ↻, and Limit, which opens a price field beside it.
- **Market is always a live price.** The sheet asks for a quote as it opens and every 30 seconds while it stays open. A quote more than two minutes old is not offered as the market; the sheet says "No live quote for CCL since 7:19 AM" instead.

- **The chat filter is gone.** It ran a second model (OpenAI's) in front of the interpreter on every post, added about 0.2 s to every real call, and saved only cents a day. The interpreter now reads every post, as it did before the filter. Connections loses its "Chat filter" step and its OpenAI key, Activity's Technical details lose the "Chat filter" line, and a setup saved with the filter on opens as it was, with the filter dropped. Its OpenAI key is no longer used; you can delete the key from your OpenAI account.

## 0.1.0-alpha.11 — developer preview

Limits and Start Copying from the command line, whole-day counts for each guru, and Chinese screens with no English left in them.

- **Change limits from the command line.** `copytrading accounts limits ACCOUNT --max-order-usd 300 …` (and the MCP tool `propose_set_account_limits`) asks to change an account's limits. The app shows each setting as it is now and as it would be, and changes nothing until you approve with Touch ID.
- **Start copying from the command line.** `copytrading start` (and `propose_start_processing`) asks the app to press **Start Copying**, with the same checks, after your Touch ID.
- **An agent's request tells you it is waiting.** A macOS notification appears when a script or agent asks for something that needs your approval; the request expires after five minutes.
- **Command-line output reads like the app.** `copytrading status` says "copying on" or "copying off", and stocks with no shares left are hidden.
- **A guru's numbers count the whole day.** The guru's page and the sidebar counted only the newest 25 posts loaded, so a busy day read low; they now count every post of the day, and every call still waiting for you.
- **Chinese screens are all Chinese.** Ignored posts, stock counts, buy, trim and close, and the copy deadline read in Chinese, and money shows as $ instead of US$.
- **The README shows the app as it is now**, in English and Chinese.

## 0.1.0-alpha.10 — developer preview

One switch per account, copying that holds up under bursts and crashes, and a calmer account page.

- **One switch per account.** Each account's page has one **Start Copying** or **Stop Copying**. Start Copying starts copying if it isn't running and copies into that account; Stop Copying stops its buys, and sells of what it already copied still follow the guru. The sidebar says which accounts copy, and with two or more accounts the toolbar offers **Stop All** while copying runs. "Entries" are gone: there is no Enable, Pause, or Resume Entries any more, and a finished setup copies into every account it saved.
- **Limits always save.** A limit changed while copying was starting used to wait as "Changed — not saved yet"; it now saves the moment the start settles, and the account page shows the new limits right away.
- **An edited Discord post no longer stops copying.** A post edited after CopyTrading first read it used to stop the Discord connection on every start ("Discord could not be reached"). The first version is the one that counts and is never copied twice; the edit is noted and reading carries on.
- **Apply Changes keeps your accounts copying.** Applying a change restarts copying; every account that was copying before copies again afterwards.
- **A lot you sold by hand stays yours.** A post whose lot you later sold from the account page no longer reads "Bought … and 1 more"; the sale shows as "You sold …".
- **A finer curve.** The day chart draws a point a minute instead of every five, and the week every 15 minutes instead of hourly. Its time marks sit evenly on the hour, and the pre-market and after-hours strips are named.
- **The day chart reads in your time.** Its hour marks and readouts use the same time zone and clock as the rest of the app (Settings → General), the opening bell and the close are marked, and no hour crowds them.
- **Cash and buying power sit with the balance**, in the line under it, so the band under the chart holds only your limits.
- **A start that fails says why in plain words**, such as "Copying didn't start: Discord could not be reached. Try again.", instead of an engine message.
- **Copying comes back after a crash.** If the engine stops while copying runs, CopyTrading restarts it and starts copying again by itself, usually within half a minute; posts sent meanwhile are still copied. Before, both accounts stayed off until you pressed Start.
- **Calls in a burst are all copied.** A buy that arrived right after another one filled could be skipped as "An open order at the broker needs your review"; several calls posted together now all trade.
- **Up to 2,000 posts read a day.** The day's limit on reads was 200 across every guru, and a busy day sent later calls, sells included, to review. A post that isn't read now says why ("Not read: today's 2,000 model reads were used up", a picture, three failed reads) instead of asking you to review a reading that never happened.
- **Plain exits are read for every guru.** "Out of NIO", "Closed UBER", and "Exited F" sell the whole position even for a guru with no playbook, and "Sold half SOFI" followed by "Closed SOFI" at the same price sells the rest instead of being dropped as a re-post.
- **Sizes in words.** "Sold a third of NIO", "added a quarter position", and "two thirds" size the order; "third time" or "next quarter" don't.
- **A sell after a new buy is a new sell.** The same "Sold all KO" posted again after the guru bought KO back sells that buy instead of being skipped as a repeat.
- **The guru's page never blanks.** A post such as "trim some KO", which names no share, made the whole posts list fail to load; it now shows as "Sell some of KO".
- **Copying starts at launch** even when you unlock after the engine is already up, and one reply the app can't read fails only that request, not every one after it.

## 0.1.0-alpha.9 — developer preview

A new look, accounts and gurus as the app's two places, and copying that keeps going when you trade by hand.

### A calmer, clearer app

- **Accounts and gurus are the sidebar.** Each account is a page: its balance and the day's change, the equity curve, then cash and buying power, and every limit under one **Limits** title with **Edit Limits** beside it: today's loss and what is in stocks against their caps, and the most an order and a stock may take. Below it, **Positions** and **Activity**; Control-1 and Control-2 switch between them. Each guru is a page too: today's numbers and every post on one timeline, a day at a time, with what each account did.
- **A new look throughout.** Names and headings in a geometric display face, labels in tracked capitals, ink lines on white, and no boxes. Grey rules are gone: sections are set apart by space and their titles, and a text field sits on a dotted line that turns solid while you type. Colour carries meaning only: sage for what went through, blush for what failed, sky for an order still at the broker, butter where your eye should land.
- **A post opens beside the page** from Needs You, Activity, or a position, with the guru's words large, a price ruler for each order, and the post's journey as one line.
- **Positions read like a terminal.** Shares line up on the decimal point, and every row says whose shares they are: "from Zhao", "yours", or both. A lot opens to the post that bought it.
- **A new icon**: a white sheet with an ink ring and a butter disc.

### Always live

- **Accounts stay live while copying is paused.** Balances, positions and the equity curve are read from Alpaca whenever the app is unlocked; copying only decides whether orders go out. The keys stay in memory and are dropped when you lock. An account that hasn't been read yet shows dashes, never $0.
- **Fills announce themselves** with a notification and a sound (Settings → General → While Copying).
- **The menu bar shows today's change** and how many calls wait for you.
- **A recap after time away**: the first open after six hours shows what filled, how each account moved, and what waits.
- **Each guru's page says what you hold from their calls** and how it stands.

### Room to change your mind

- **A sale or a confirmed copy waits a few seconds with Undo** before it leaves for Alpaca (Off, 5 s or 10 s in Settings). A skipped call can be brought back for ten seconds, also with ⌘Z.
- **⌘K (or ⌘F) opens a palette** that finds any account, guru or page, a few safe actions, and posts by their words.
- **The window reopens where you left it**, on the same page and tab.

### Copying

- **Shares you buy or sell in Alpaca yourself sync on their own** ([ADR-0011](docs/adr/0011-holdings-sync-from-filled-counts.md)). Copied shares still held stay copied and the rest count as yours; a shortfall takes the oldest copied buys first. Activity says what happened in a sentence, and copying never stops for it. While an order you placed is still open in that stock, it waits for it.
- **A sell with no price sells at the market**, as a limit 1% under the bid ("sell wmt half"), instead of waiting for you. With no fresh bid it waits and tries again until the post is too old; a vague trim with no size still waits for you.
- **Changed limits reach running copying at once**, the moment the account sheet closes; Edit Limits opens straight on them.
- **Holdings questions read as plain rows** and say when an order placed outside the app has to fill or be cancelled first. Resuming entries says why it can't, in your language.
- **Review and Correct is plain choices**: buy or sell, the stocks you hold, how much, the price, the accounts, and one button that says what it will do.
- **The interpreter writes its summary in the post's language.**

### Setup

- **Import Setup…** (File menu) fills Connections from a key file you choose.
- **A guru's settings show what each call buys** in that account: the full position, a 1/6 and a 1/2 call, and a call with no size.
- **Times read on one clock**, with a time-zone setting, and a newer version is offered in the window.
- **Discord reconnects on its own.** A dropped connection is tried again after 5 s, then less often up to every 5 minutes, instead of staying down until copying restarts. A token Discord turns down says so on the Engine page.
- **A changed limit always applies at once.** A resume that lost Discord while starting but kept copying no longer leaves the setup "waiting to confirm", which had sent limit edits to Apply Changes.
- **A setup that can't start says why.** If another CopyTrading on this Mac is already copying into the same Alpaca account, Start Copying says so instead of a bare failure, and a first setup no longer mentions a previous one.

## 0.1.0-alpha.8 — developer preview

Changes to your setup apply while copying runs.

- **Apply Changes while copying.** A limit or anything else changed in Connections used to stay "Changed — not saved yet" until you paused copying and started again. While copying runs, Start Copying now reads **Apply Changes**: one press pauses copying for a moment, checks the new setup, and copies with it. Posts that arrive in between are read when copying resumes. Accounts offers Apply Changes beside an edited account. If the check fails, or you close the readings without starting, copying continues with your saved setup and says your changes weren't saved. You stay on the screen where you made the change.
- **A failed check no longer locks Start Copying.** A single "Discord didn't answer in time" used to grey out Start Copying while Discord read Connected. The button now needs only the setup filled in, since it checks every connection again.

## 0.1.0-alpha.7 — developer preview

Setup walks you through itself, the interpreter reads each post knowing what the guru already bought, and four per-guru switches are gone ([ADR-0010](docs/adr/0010-the-reader-reads-rules-pick-shares.md)).

### Setup

- **A first launch walks you through setup.** CopyTrading opens on Connections with a short tour: it points at the next thing to do, from the Discord row to its Channel IDs and token, an AI service and its key, a paper account, a guru, and Start Copying, and moves on by itself as each is done. Inside a connect sheet the field and its hint share one outlined card, so it never covers the sheet's buttons or a failed check. End Tour is remembered; Getting Started's **Show Me Around** starts it again.
- **Getting Started is a guide, not a checklist.** It opens with Show Me Around, then draws how a post becomes a trade, one SOUN call from the guru's post to the sale: click a step for one card on what happens there and what you control, with a link to where you set it. Today and Activity's **Continue Setup** starts the tour.
- **Less work in the background.** The engine heartbeat in Settings pauses while the window is in the background, and animations stop when they have shown their change, instead of running forever.
- **Start Copying in Setup Check starts copying.** It used to check everything again and reopen the same sheet, until you found **These Readings Look Right** above the examples. Pressing Start Copying beside the readings now approves them, and Start Copying on Connections opens them for a look first. Fractions read as 1/6, a sell example no longer warns that nothing is held, and each connection check says what it found in words ("Signed in to Discord", "Alpaca paper account found") instead of the engine's raw IDs. A connect sheet reads **Connect** until its service has connected.
- **No more "Public Discord authorization: Unsupported".** Connection checks showed this row and a "Release gate" warning on every check, though neither ever stopped a start; both are gone.
- **An account left by an older version no longer blocks setup.** Connection checks said "Configuration: Couldn't check this connection" when an older version had left an empty account behind that the app doesn't show; it is now checked and set aside.
- **Claude models connect again.** Connect for Anthropic said "The model answered, but couldn't read a test post" for every Claude model; Sonnet 5.5, Opus 5.5, and Haiku 4.5 now connect and read posts.
- **Another copy of CopyTrading is named.** When an installed copy and another build both run, the second one's engine cannot start; the banner now says so and offers **Quit the Other Copy**, instead of "stopped because of an error".

### How a post becomes an order

- **The interpreter sees the guru's recent calls.** Beside each post it is shown every buy the guru still holds and the last ten closed calls (stock, price, and size only, never old posts), and your own corrections in place of its readings. So "sold half of the 39.5 IREN" sells from that buy, "out of IREN" sells from every IREN buy, and a re-post of a call already copied is recognised.
- **Every buy of a stock joins one position**, which remembers each buy's price. A sell that names a buy price sells from the buys at that price; one that names none sells the same share of every buy. A named price you hold no buy at waits for you.
- **Removed: four switches per guru**: what a sell refers to, buys in batches, the default share, and whether "half" counts from the first buy. Write the guru's habits in the playbook instead ("第二批 means 1/3"; "Sell fractions count from the original buy"); Learn drafts them. A post with no size buys the full position, trimmed by your maximum per order. A batch or a vague trim ("took some off") that the playbook gives no size waits for you. Your saved setup is from an older version, so CopyTrading asks you to set up again.
- **Re-posted calls, read rather than matched.** With Skip re-posted calls on, a call the interpreter reads as restating one of the guru's within the time you set counts once; a restatement after that waits for you, and Activity's "Read as" says "A re-post of an earlier call". Turn the setting off to copy every post.
- **Guru examples can state the price and the buy a sell comes from**, and the check compares them with what the interpreter reads.
- **Copying a call by hand:** a sell may leave "Sells from the buy at" empty to sell from every buy.

## 0.1.0-alpha.6 — developer preview

Every copying rule run against DeepSeek and Alpaca paper, in regular hours and overnight; the ways copying could stop or buy twice are fixed, and skipping re-posted calls is now your choice per guru.

- **A ticker Alpaca does not list no longer stops copying.** A guru's typo or a delisted stock used to take the account offline until you restarted; the call is now skipped as a stock the broker does not support, and the next call trades.
- **A brief Alpaca outage no longer stops copying.** A dropped connection, a rate limit, or an outage on Alpaca's side used to stop the account for good; it now tries again on its own, first after a second and then less often, also while Start Copying connects. Rejected keys still stop it, because only you can fix those.
- **Skip re-posted calls is now a setting for each guru** (Connections → the guru → How they trade). On by default at 10 minutes: the same call again (same stock, price, and size, as the interpreter reads it) within that time counts once, and a repeated sell counts once all day. Choose any time from 1 minute to a day, or turn it off to copy every post.
- **A stock mismatch clears itself.** When shares you traded outside CopyTrading are gone again, the red "ownership mismatch" warning on Accounts now goes away by itself, and the stock is copied again. It used to stay until a restart, and every call for that stock was refused meanwhile.
- **A call you approved is approved once.** An approved call used to stay under Waiting for You until 20:00, and approving it again bought again. It now leaves the list as soon as you approve it, and the engine refuses a second order for the same post and stock while the first is open or filled.
- **An order you placed on Alpaca yourself now says so.** The first time an account connects, CopyTrading records what it already holds, so an open order placed outside the app must be cancelled or filled first. Accounts and Start Copying now say "Cancel the orders open at Alpaca first" instead of "The account could not be reached".

## 0.1.0-alpha.5 — developer preview

The first release delivered through Check for Updates…, to confirm that updating from 0.1.0-alpha.4 works end to end. The app is otherwise unchanged.

## 0.1.0-alpha.4 — developer preview

Every button tested against the real app and Alpaca paper, and the ones that did not work now do.

- **Selling a lot works while the market is open.** Accounts → Sell… used to refuse every sale during market hours, because prices moved between Review Sale and Sell. Price movement no longer blocks it; your limits are still checked when you press Sell.
- **Ask me before sending orders works.** Approve… on a waiting call opens the call already filled in and sends it after Preview and Confirm; before, approving always failed. Review and Correct works for every post, not only the first one captured.
- **Backups and restore work for accounts connected to Alpaca.** Create Backup…, Restore from Backup…, and Restore This Backup all failed once an account had connected; they now back up and restore it, and messages say what happened in plain words.
- **"After a restart: Wait for me / Carry on by itself"** replaces "Recovery: Manual / Automatic" on each account.
- **"In stocks"** replaces "Copied exposure": the number includes shares you bought yourself, as the account's limit always did.
- **Switches have names for VoiceOver** in the account, guru, and review sheets, instead of "1, checkbox".
- **Updates come through Sparkle.** Check for Updates… (in the CopyTrading menu and Settings → Updates) shows what's new, downloads the release, checks its signature, and installs when you say so; the app also checks once a day, which you can turn off. Settings shows the full version, such as 0.1.0-alpha.4. Copies from before this release update once by hand ([ADR-0009](docs/adr/0009-updates-with-sparkle.md)).
- **A correction that cannot be recorded no longer stops the engine**; you see why instead ("Start copying first…" when copying is paused).

## 0.1.0-alpha.3 — developer preview

Simpler setup, a Mac that stays awake while copying, and a guide that follows one post from Discord to your account.

- **Getting Started follows a post from start to finish:** a guru posts, the AI reads it, your limits check it, the order goes to Alpaca, you see what happened, and the guru sells. Each step says what you control and what to keep in mind, then "Before you go" lists what to know first. Setup steps open their help only when you click them.
- **Keep this Mac awake while copying** (Settings → General, on by default). While copying is on, CopyTrading keeps the Mac from going to sleep on its own, so no post is missed; the screen can still turn off and lock. Closing a MacBook's lid still puts it to sleep unless it's plugged in with a display connected.
- **Removed: the guru's message prefix.** Each channel carries one guru, so every post in it is read and a guru no longer needs a prefix; chatter is still read as talk and ignored. Learn no longer drafts one.
- **Removed: Market move allowed.** A buy is no longer held when the price has moved away from the guru's price; Maximum above signal price still caps what you pay. Your saved setup is from an older version, so CopyTrading asks you to set up again.

## 0.1.0-alpha.2 — developer preview

Every guru's post is now read into one shape and plain rules turn it into orders ([ADR-0007](docs/adr/0007-one-reading-contract.md)), setup is one page that checks each connection as you add it, and an account can ask you to approve every order before it is sent ([ADR-0008](docs/adr/0008-optional-order-approval.md)).

### Setup

- **Connections is the one place to set up**, in five numbered steps: Discord, the interpreter, broker accounts, gurus, and alerts (optional). Each number turns into a green check when its step is done. People and Accounts show what is saved and point back to Connections.
- **Connect checks the service there and then.** A row reads **Connected** once Discord, the model, Alpaca, or the alert channel answers. When one doesn't, its sheet stays open and says what to fix in plain words: a rejected key, a channel your account can't read, a server that isn't running.
- **A mistyped model name is caught** ("DeepSeek has no model called “dpeeseek-flash”") with a one-click **Use deepseek-flash**. Picking a service suggests a model only when you choose it.
- **One Start Copying** at the foot of Connections replaces Check Setup: it says how far the setup has come, checks everything, then saves and starts.
- **A connect sheet for each service**, with its logo, what it is for, a link to where its key lives, and step-by-step help. Every service in Connections shows its logo.
- **Account limits have an example behind each one**, and live accounts show where to get live keys. The broker poll interval is no longer a setting.
- Market hours are shown in New York time and your own.

### How a post becomes an order

- **One reading for every guru.** The model reads each post as a trade made, an instruction, a condition, a suggestion, or talk, with each buy and sell's price, size, and the buy a sell refers to, every value in the post's own words. A reading that cites words the post doesn't contain goes back to the model once with the reason.
- **One guru per account.** A guru's full position is its account's maximum per stock, so a 1/6 call buys a sixth of it and a call that names no size buys all of it (or waits, if you choose). The maximum per order trims a buy and says so. Fixed dollars per entry are gone; the app asks you to set up again.
- **How each guru trades.** Set whether a sell refers to the buy price it names (each buy is its own lot) or to the whole position (every buy of a stock is one lot), and how many batches make a full position.
- **Market moved.** If the price has moved more than 5% from the guru's price, up or down, the buy waits for you to decide. You set the percentage per account.
- **Sells are limit orders.** A copied sell is a limit order at all hours, no lower than 1% under the guru's price ("Maximum below signal price", set per account), where it used to sell at market in regular hours. A sell that hasn't filled by the order timeout is cancelled and the shares stay yours.

### Ask me before orders are sent

- **Optional, per account, off by default.** "Ask me before sending orders" (in an account's Behavior settings, paper or live) holds every order the account would have sent. It waits in Activity as "Waiting for your approval"; **Approve…** previews it fresh and sends it after Touch ID, and **Skip** drops it. A held call expires when its trading day ends ([ADR-0008](docs/adr/0008-optional-order-approval.md)).
- Sending an order by hand into a live account, or selling a lot from Accounts, asks for Touch ID. Paper accounts ask only when they have asked to approve orders.

### Waiting for you

- Conditions, suggestions, ranges, posts with no price, and buys the market has moved away from wait for you, with an alert. **Copy…** opens the call already filled in for you to check, then previews it in each account; **Skip** takes it off your list. A call can be copied until its trading day ends at 20:00 New York time, and only from an account that is still waiting on it, so a copy never doubles an order.

### Activity

- Each post is one card: the post with the words the reader took each value from marked, **Read as** in your language, and **Your account** with what happened and why. Every post ends **Traded**, **Traded smaller** (and by how much), **Waiting for you**, **Skipped** (which limit, with its numbers), or **Ignored**. **Needs Review** is now **Waiting for You**.

### Gurus

- **Try it on recent posts** reads a guru's last 15 posts with the settings you're editing and shows what each would have done, before you switch them on. Nothing is placed.

### Alerts and safety

- **Alerts can go to a Discord channel** through a webhook, as well as to Telegram. Mentions in alerts never ping anyone.
- **Live accounts ask for Touch ID** before copying starts and before entries are turned on.
- "Sell half of what's left" now sells half of what is left, not half of the original position.

### Engine

- **Fills arrive the moment they happen.** While Alpaca's order stream is live and nothing is waiting on a clock, each account checks the broker every 30 seconds instead of every 2. A new call is acted on at once.
- **Buys at the guru's same price are one position.** Two buys of a stock at one price join one lot, so a later "sell half of that lot" sells half of both instead of being skipped.
- **Prices written with a Chinese full stop are read.** A call like `386.2出一半381。3的gld` was held for review; it now trades.
- **Quotes work, including overnight.** Every quote failed to decode, so orders recorded none and manual sales had no price; overnight they now come from Alpaca's overnight venue instead of the last close.
- An unreachable model server is reported as unreachable, not as a model that misread a post.

### Look and feel

- Sheets carry serif titles, every switch is one compact size, and empty screens read as phrases.
- The README says up front that CopyTrading is not financial advice.
- Limits, reasons and messages are written in short plain sentences, in English and 简体中文, and the "You're copying" icon ripples a few times and rests instead of animating forever.


## 0.1.0-alpha.1 — developer preview

The first developer preview. CopyTrading reads the stock calls traders post on Discord, turns each one into an exact order, checks it against per-account limits, and places it with Alpaca. A native macOS app supervises a local Python engine that owns every decision.

### The app

- **Today** shows the day's change across accounts, the broker's equity curve, what happened to each post, and how close each account is to its limits. The chart draws a smooth line on chart paper across the hours with data, offers a range (1D, 1W, 1M, 3M, 1Y) or any past day, reads the value under the pointer, measures between two points when you drag, and ends at the live broker balance. **By account** compares each account's change on one percent scale.
- **Activity** reads each post as what it asked for ("Buy NVDA at $121.40"), with each account's orders and fills. Technical details show the post's trip (Captured → Read → Delivered), who read it, any edits, and the Discord IDs.
- **People** shows each guru as a card in their own color, with their latest call, a trail of how their recent posts went, their record, and the accounts that copy them.
- **Accounts** shows the broker's balance, cash, buying power, limits, and holdings. Each position opens into its **lots**: one per copied buy, naming the guru, the post, and when it bought. **Sell…** sells a lot after showing the live quote and the order. Live accounts ask for Touch ID, and a retried sale is never sent twice.
- **Assistant.** ⌘J opens a panel where you ask about your trading in plain words: why a post was skipped, how a guru did this week, what an account holds. Answers come from your real posts, accounts, and setup. It pauses copying when you ask; anything that could trade is only a proposal you approve with Touch ID. It uses the model you chose for reading posts and forgets the conversation when you lock or quit.
- **Diagnostics** reads the engine's private log directly: search it, filter by captures, trading, or problems, and open any record with keys removed, even while the engine is stopped.
- **English and 简体中文.** Settings → General → Language switches the whole app, and the assistant answers in the language you ask in.
- The toolbar always shows Paper or Live, how fresh the numbers are (⌘R refreshes), and Start / Pause Copying. ⌘1–⌘6 jump between screens, and the menu bar shows today's change.

### First run and setup

- **Getting Started** is a guide with a five-step checklist that ticks itself as you go, steps for finding every key and ID, pictures of each screen, the safety controls, and every shortcut.
- **Connections** holds Discord, the model that reads posts, and Telegram alerts, closing with **Setup Tips**. Gurus are added in **People** and broker accounts in **Accounts**. **Check Setup** tests the real services before **Start Copying** saves anything, and a failed check keeps everything you typed.
- **Learn from Channel** reads a guru's recent posts and drafts a playbook and examples for you to edit.
- **Any model service** reads posts: Anthropic, OpenAI, Google Gemini, DeepSeek, OpenRouter, Groq, xAI, Mistral, Together AI, Fireworks AI, Cerebras, Moonshot AI (Kimi), Ollama on this Mac, or any OpenAI-compatible address (https unless it runs on this Mac).
- New accounts start with entries off. Keys live in the macOS Keychain, and locking wipes anything typed but not saved.

### Engine and trading

- Every ticker, price, and fraction must appear in the post itself, so a model cannot invent a number. A post that fails those checks, arrives too late, or carries images goes to review without stopping copying.
- Daily loss, per-order, per-symbol, and total exposure limits are checked on every order. Each guru-to-account link has its own sizing: fixed dollars per entry, or a share of a full-position budget.
- Accounts take the same post side by side. Decisions and orders are stored durably in SQLite and reconciled with the broker after a crash or sleep, so a signal that expires while the app is closed never becomes a late order. Alpaca's live order updates reconcile an account as soon as a fill lands.
- Exits copy outside regular hours when the account allows extended or overnight trading.

### Run the engine without the app

- **`copytrading-server`** runs the same engine on macOS or Linux from a commented `copytrading.toml` and keys in environment variables. `check` tests every service without trading; `run` starts copying and stops cleanly on Ctrl-C or SIGTERM. A Docker image is included.

### Command line and agents

- The `copytrading` CLI and MCP server let you, a script, or a coding agent read the running app and pause it. Anything that could trade becomes a proposal the owner approves with Touch ID, and every request is written to an audit log.
