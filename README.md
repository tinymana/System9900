# System 9900

A front desk game played on a green-screen terminal. It is June 2001 and you run reservations at a small timeshare resort. Guests call, fax and walk up. You fix it all with menu numbers and function keys.

**Play it: https://tinymana.github.io/System9900/**

Or open `index.html` in a browser. There is nothing to install or build.

## The job

- Book rentals, mark owners' exchanged weeks as `EV`, and key in the RCI and II guests who fill them
- Unblock and block rooms so a split week ends up in one unit for the whole stay
- Move one of two guests sold the same unit, fix the wrong week, find a room for the stay Dale forgot to block
- Look up owners, take maintenance fees, file rental agreements, record deed transfers, add notes
- Hire staff once you make Senior Clerk (menu 16), put them on the desk, the phones or nights, and live with their mistakes
- Price red, white and blue weeks, run the rental program and read the monthly report once you make Desk Supervisor (menus 10 and 17)
- Check guests in and out, run the night audit, improve the property, take on two more resorts

The clock only moves when you press Enter or a function key. The game saves in your browser after every key.

## Keys

| Key | What it does |
| --- | --- |
| Enter | Send the screen |
| Tab, Shift+Tab | Next or previous field |
| F1 | Help (adds a note on the Owner Notes screen) |
| F2 | Name search, or change a reservation |
| F6 | Update an owner's address, or open the room chart |
| F3 | Change resort (type the 3-letter code first) |
| F4 | Back |
| F9 | Next call. If nobody is waiting, runs the clock to the next one |
| F12 or Esc | Cancel to the menu |
| Keypad + | Field Exit |

Shortcuts at the menu: `1 10234` opens a reservation, `13 2004` an owner, `U 10234` unblocks a stay, `B 10234 201` blocks it into unit 201.

Choose `7` in a reservation, then type a room number to block it. Blank the room out to unblock. Leave it blank, or type a room that is taken, and it offers the closest open room by number. `7 201` does it in one line.

Everything can also be clicked or tapped, and there is an on-screen keyboard for phones.

## Reservations

A reservation has three parts: the top line (initials and code, refer, rate, start, nights, end, code, unit type), name and address, then card, rack total, deposit, confirmation and room block. A number menu at the bottom opens each part: 1 top line, 2 name and address, 3 payment, 4 note, 7 (or 5) room block, 8 check in, 9 check out, 10 cancel.

Codes fill in the rate: `RT` regular time, `BT` bonus time, `VT` vacation time, `RV` rental by owner, `EV` exchanged and waiting for a guest, `EX` exchange guest, `BB` bulk bank (booked by hand at the end of each year and given to owners who missed their week, menu 3 then F7), `RR` rack rate, `R1` to `R5` rental discounts. Menu 10 is the resort guide: each resort's rates, deposit, seasons and rules. Type over the rate to change it. The percentages are in `CODES` in `js/data.js`, and each resort's deposit and cancellation rule is in `RESORTS`.

You sign with three initials and a three-digit code that never shows. It is only a game code, saved in your browser, so do not use a real PIN.

## Career

A year is 52 resort weeks, and a career runs up to 10 years. The board grades each week you work and the points earn promotions. Between weeks you can take up to five off while a relief crew runs the desk.

## Colors

The game starts on a green terminal. After the first week head office swaps it for a PC, which unlocks colors. You can also buy the PC early for $900 in menu 12.

The Colors button under the screen sets any background and any font color, or picks one of eight ready-made looks. Your choice is remembered.

## Files

| File | What is in it |
| --- | --- |
| `js/data.js` | Resorts, unit lists, names, prices, upgrades, how-to steps |
| `js/sim.js` | The resort: reservations, room blocking, tickets, money, night audit |
| `js/term.js` | The 24x80 display: fields, cursor, typing rules |
| `js/screens.js` | The menu and every screen |
| `js/desk.js` | Phone lines, notes and faxes, sound, phone layout |

To change the resorts or units, edit `RESORTS` in `js/data.js`.

## Tests

- `node test/sim.test.js` plays 25 three-week games against the rules
- `python3 test/play.py 10` types its way through ten days on the real screens (needs Playwright). Add `rich` to open all three resorts

## Fonts

Terminal lettering is built from [3270font](https://github.com/rbanffy/3270font). Archivo Narrow and Patrick Hand are under the SIL Open Font License. Licenses are in `fonts/`.
