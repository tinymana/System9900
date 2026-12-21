# System 9900

A browser game that recreates a timeshare company's text-based reservation terminal, for someone who used the real one from 2001 to 2017. Faithfulness to how the work felt comes first: fast, keyboard-only, therapeutic.

Plain HTML, CSS and scripts. No build step, no libraries. Open `index.html`.

## What was remembered, and must stay

- Menu 1 search by reservation number, 5 availability, 8 arrivals, 13 owner master. Resort code plus F3 changes resort, F4 goes back, F12 cancels. F2 in 13 is name search.
- Initials (3 letters) and a hidden 3-digit code sign every reservation and owner note.
- Reservation, top line in this order: initials, refer, rate, start, nights, end, code. Then name and address. Then card, rack total, deposit, cancellation, confirmation (0 none, 1 postal mail, 2 email) and room block. The number menu covers the third part: 1 change, 2 name and address, 3 third part, 4 one-line note, 5 or 7 room block.
- Codes: RT, BT (50%), VT (30% off), RV, RR (rack), R1 (10% off), EV (exchanged, no guest yet), EX (guest on file). The code fills in the rate, and the rate can be typed over.
- Exchanges are two faxes. The deposit report turns the owner's RT into EV. The weekly inbound report supplies the guest and turns EV into EX. The owner stays on the reservation.
- Owner master: O is booking history, two lines a stay, and a typed reservation number opens it. N is notes history, and F1 inside N adds one. D checks availability (A also works), P payment, R rental agreement on file, T deed transfer.
- A deed transfer opens a new account. The former owner keeps the old number, shows dim in search, and N and O still work.
- Every owner has a room and week on file, floaters too. Odd and even year owners pay half every year. Seasons are red, white and blue. 52-week calendar.
- Rental agreement: the company takes 10%. The rental shows on the owner's account, and owners call because they never read what they signed.
- Bulk bank: at the end of every year each resort's BB weeks for next year are booked by hand, one reservation each (code BB). Owners who missed last year's week can be given one (menu 3, F7).
- Rarely an account is in collections. C on the owner record gives the agency's number. The desk can't take payment or book those accounts.
- Green on black first. The PC and its colors come later in the game.

## Made up, safe to change

Resort names, prices, seasons, deposits, cutoffs, bonus time windows, R2 to R5 percentages and who gets them, escrow amounts, menu 2, 3, 6, 7, 9 to 12, 14 and 15, and 8, 9 and 10 on the reservation menu.

## Staff

Menu 16. Staff work the queue with `autoSolve()` in `js/sim.js`, the same solver the tests use. Their accuracy decides how often a job goes wrong; the night clerk's accuracy decides how many overnight mistakes appear. Dale is the night clerk at PDC and can be let go.

## Money

Unlocks at Desk Supervisor. Each resort's base rate times its season % (red, white, blue) is the rack rate for that week; renters expect more in red weeks. Owner weeks with a rental agreement get a real renter booked three weeks ahead, code RV, on the owner's account. The company keeps 10% and 90% goes to escrow, mailed at the new year. Owners call to complain because they never read the agreement (remembered). `S.hist` keeps one line a day for the monthly report (menu 17).

## Working on it

- `js/sim.js` holds the rules and never touches the page. `js/screens.js` holds every screen. `js/data.js` holds names, codes, resorts and how-to text.
- Every request a guest makes must be solvable, or "Tell them no" must be the right answer.
- Saved games must keep loading. `load()` in `js/sim.js` brings old ones up to date.
- Screens are 80 columns by 24 rows. Row 22 is messages, 23 and 24 are keys.
- Fictional people only. Never ask for a real card number or PIN.
- Before pushing, run `node test/sim.test.js` and `python3 test/play.py 10`.
