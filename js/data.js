// Static game data: resorts, people, upgrades and the words callers use.
(function (G) {
  const LAST = ('ABBOTT ACOSTA AMES BARLOW BECKER BOYLE BRANDT CALDWELL CARMONA CHO COLLIER CRANE DALTON DELGADO DORSEY DUARTE EASTON ' +
    'ELLIS ESPINOZA FALK FERRARO FINCH FOWLER GALLO GARZA GIBBS GRADY GUERRA HALE HANLEY HASKINS HOBBS HOLT HUYNH IBARRA INGRAM JARVIS ' +
    'JENNINGS KAPLAN KEANE KIRBY KLEIN KOWALSKI LAMB LARSEN LEDGER LOWE LUJAN MACIAS MADDOX MARSH MCBRIDE MERCADO MILLS MOSS NAVARRO ' +
    'NOLAN NUNEZ OAKES OCHOA OLSEN ORTEGA PARK PATEL PEREZ PIKE PRUITT QUINN RAMOS REYES RIGGS ROMANO ROWE SANTOS SAWYER SCHMIDT SHAW ' +
    'SLOAN STARK SUTTER TATE THORNE TRAN TREJO TUCKER UNGER VANCE VEGA VOSS WALSH WARD WEBER WILCOX WOLFE WYATT YATES YBARRA YORK ZAMORA ZELLER').split(' ');
  const FIRST = ('ALMA ANDRE ANITA ARTHUR BETTY BRENDA CARL CARMEN CECIL CLARA CURTIS DANA DEBRA DENNIS DORIS EARL EDNA ELENA ERNEST FELIX FRANK GAIL ' +
    'GLEN GLORIA GRACE HAROLD HECTOR HELEN IRENE IVAN JANET JOAN JORGE JUDY JUNE KAREN KEITH LEON LINDA LOIS LUIS LYLE MARTA MAY MILTON MONA ' +
    'NANCY NEIL NORA OSCAR PAM PEDRO PHIL RALPH RITA ROSA ROY RUTH SAL SHIRLEY STAN SUE TERRY TONY VERA VIOLET WALT WANDA WAYNE YOLANDA').split(' ');
  const STREET = 'ALDER BIRCH CANYON CEDAR COLLEGE ELM FOOTHILL GROVE HARBOR HILLCREST JUNIPER LAUREL LINCOLN MAPLE MESA OAK ORCHARD PALM PINE RIDGE SPRUCE SUNSET VALLEY WILLOW'.split(' ');
  const CITY = ['RIVERSIDE CA 92501', 'FRESNO CA 93701', 'TUCSON AZ 85701', 'RENO NV 89501', 'BOISE ID 83702', 'MESA AZ 85201', 'SALEM OR 97301', 'PROVO UT 84601', 'TACOMA WA 98402', 'DENVER CO 80202', 'EL PASO TX 79901', 'OMAHA NE 68102'];

  const RESORTS = {
    PDC: { name: 'PELICAN DUNES CLUB', place: 'ON THE BEACH', dep: 1, hours: 72, blocks: true, bonus: 30, red: [[22, 36], [51, 1]], white: [[10, 21], [37, 44]], units: '101ST 102ST 103ST 104ST 201:1B 202:1B 203:1B 204:1B 205:1B 301:2B 302:2B 303:2B', views: ['GARDEN', 'OCEAN', 'COURTYARD'] },
    LTL: { name: 'LAKE TIMBER LODGE', place: 'IN THE PINES', dep: 0, hours: 24, blocks: true, bonus: 14, red: [[24, 35], [50, 10]], white: [[11, 13], [36, 42]], units: '1:1B 2:1B 3:1B 4:1B 5:1B 6:2B 7:2B 8:2B 9:2B 10:2B', views: ['LAKE', 'FOREST'] },
    SGR: { name: 'SAGUARO RIM VILLAS', place: 'IN THE DESERT', dep: 1, hours: 168, blocks: false, bonus: 21, red: [[46, 17]], white: [[18, 22], [38, 45]], units: '11ST 12ST 13ST 14ST 21:1B 22:1B 23:1B 24:1B 31:2B 32:2B 33:2B 34:2B', views: ['MESA', 'POOL'] },
  };
  const TYPES = ['ST', '1B', '2B'];
  const TYPENAME = { ST: 'studio', '1B': '1-bedroom', '2B': '2-bedroom' };
  const MARKET = { ST: 89, '1B': 129, '2B': 179 };

  // What the stay is. f is the share of the nightly rate the code charges; who may use it is in "for".
  const CODES = {
    RT: { name: 'REGULAR TIME', f: 0, for: ['OWN'] }, BT: { name: 'BONUS TIME', f: .5, for: ['OWN'] }, VT: { name: 'VACATION TIME', f: .7, for: ['OWN'] }, RV: { name: 'RENTED BY OWNER', f: 0, for: ['OWN', 'RNT'] },
    RR: { name: 'RACK RATE', f: 1, for: ['RNT'] }, R1: { name: 'RENTAL 10% OFF', f: .9, for: ['RNT'] }, R2: { name: 'RENTAL 20% OFF', f: .8, for: ['RNT'] }, R3: { name: 'RENTAL 30% OFF', f: .7, for: ['RNT'] }, R4: { name: 'RENTAL 40% OFF', f: .6, for: ['RNT'] }, R5: { name: 'RENTAL 50% OFF', f: .5, for: ['RNT'] },
    EV: { name: 'EXCHANGED, WAITING FOR A GUEST', f: 0, for: ['OWN', 'RCI', 'II', 'OTH'] }, EX: { name: 'EXCHANGE GUEST', f: 0, for: ['RCI', 'II', 'OTH'] },
    BB: { name: 'BULK BANK', f: 0, for: ['OWN'] },
  };
  // Who gets which rental code. Shown in the resort guide.
  const RATEFOR = [['RR', 'RACK RATE'], ['R1', 'AAA'], ['R2', 'STAYS OF 7 NIGHTS OR MORE'], ['R3', 'SENT BY AN OWNER'], ['R4', 'RESORT EMPLOYEES'], ['R5', 'MANAGER ONLY']];
  const REFER = { OWN: 'OWNER', RCI: 'RCI', II: 'II', OTH: 'OTHER', RNT: 'RENT' };

  // Initials found in old notes: people at the resort desk, and the call center (CC).
  const STAFF = { desk: ['KMS', 'RTB', 'LJP', 'DAL', 'MGV', 'TAC'], cc: ['CJW', 'SRD', 'BNH', 'PAM', 'EVO', 'JLT'], old: ['HWB', 'GLO', 'NED', 'VIV'] };
  const OLDNOTES = ['CALLED RE MAINT FEE. EXPLAINED IT AGAIN', 'WANTS SAME UNIT AS LAST YEAR', 'LEFT MSG ON MACHINE', 'MAIL CAME BACK. NEED NEW ADDRESS', 'NEW ADDRESS UPDATED', 'SENT COPY OF DEED', 'FEE PD BY PHONE', 'FEE PD BY CHECK, MAILED RECEIPT', 'POOL WAS CLOSED. GAVE LATE CHECKOUT',
    'ASKED ABOUT SELLING WEEK. TOLD WE DO NOT BUY BACK', 'ASKED FOR MGR. MGR AT LUNCH', 'MGR CALLED BACK. ALL SET', 'DO NOT PUT NEAR THE ELEVATOR', 'SPELLING OF LAST NAME CORRECTED', 'REMINDED THEM ABOUT CHECK IN TIME', 'WILL BE LATE, LEAVE KEY IN DROP BOX', 'VERY NICE COUPLE', 'WANTS BONUS TIME IN SPRING. WILL CALL',
    'NO BONUS TIME OPEN. PUT ON WAIT LIST', 'EXPLAINED HOW TO BANK WITH RCI', 'EXPLAINED HOW TO BANK WITH II', 'CHANGED WEEK, SEE RES', 'LOST SWIM TRUNKS. NOT FOUND', 'FOUND SWIM TRUNKS. MAILED', 'SAYS HE NEVER GOT THE NEWSLETTER', 'SON WILL USE THE WEEK THIS YEAR', 'TRANSFERRED FROM CALL CENTER', 'CALLED THE WRONG RESORT'];

  // Collection agencies (made up). The desk only gives out the number.
  const AGENCY = [['TRI-STATE RECOVERY', '1-800-555-0147'], ['PINNACLE CREDIT SERVICES', '1-800-555-0162'], ['DESERT FINANCIAL RECOVERY', '1-800-555-0119']];

  const UPGRADES = [
    { id: 'BEDS', name: 'NEW MATTRESSES THROUGHOUT', cost: 1800, does: 'GUEST RATING +4' },
    { id: 'WASH', name: 'SECOND WASHER AND DRYER', cost: 1200, does: 'UNITS CLEAN IN 50 MIN, NOT 75' },
    { id: 'DALE', name: 'SEND DALE TO RESERVATIONS CLASS', cost: 1500, does: 'HALF THE OVERNIGHT MISTAKES' },
    { id: 'DSL', name: 'HIGH-SPEED INTERNET (DSL)', cost: 2600, does: 'RENTERS PAY 8% MORE' },
    { id: 'POOL', name: 'RESURFACE THE POOL', cost: 4200, does: 'RATING +5, RENTERS PAY 10% MORE' },
    { id: 'BLDG', name: 'FINISH TWO MORE 1-BEDROOMS', cost: 6500, does: 'ADDS UNITS 206 AND 207 AT PDC' },
    { id: 'LTL', name: 'CONTRACT: LAKE TIMBER LODGE', cost: 7500, does: '10 MORE UNITS UNDER RESORT LTL' },
    { id: 'SGR', name: 'CONTRACT: SAGUARO RIM VILLAS', cost: 14000, does: '12 MORE UNITS UNDER RESORT SGR' },
    { id: 'PC', name: 'SWAP THE TERMINAL FOR A PC', cost: 900, does: 'PICK COLORS. FREE ON 06/08/01' },
  ];

  const THANKS = ['Perfect. You are a lifesaver.', 'That was fast!', 'Wonderful, thank you.', 'Great. See you soon.', 'Oh good, I was worried.', 'You should run the place.', 'Got it. Thanks so much.', 'Bless you. Have a good one.'];
  const DALE = ['Sorry. Dale', 'My bad. -Dale', 'It was late. -Dale', 'System did it. -Dale', 'Owe you a coffee. -Dale', 'Long night. -Dale'];

  // Short procedures shown on a ticket. Keys refer to the green screen.
  const HOW = {
    RENTAL: ['Menu 5 shows which units are open for the dates.', 'Put 1 beside a unit to book it (or use menu 2).', 'Type your initials and code, then the caller\'s name and address. The code fills in the rate. Menu 10 says who gets which.', 'Enter finds a room. Enter again gives you the reservation number.'],
    FLEX: ['Menu 5: try arrival dates in the range until a unit is open for the whole stay.', 'Put 1 beside the unit, then fill in the reservation.'],
    INBOUND: ['Menu 3 lists the exchanged weeks waiting for a guest.', 'Find the one with that start date and owner, and pick it.', 'Your initials and code, then the new guest. It goes from EV to EX.'],
    DEPOSIT: ['Menu 13 and the owner\'s account number.', 'O for their history, then the reservation with that start date.', '1, your initials and code, then change the code from RT to EV.'],
    AGREE: ['Menu 13 and the account number.', 'R beside the week, Enter.'],
    DEED: ['Menu 13 and the old owner\'s account number.', 'T beside the week that sold.', 'Type in the new owner. They get their own account, and the old one stays on file.'],
    NOROOM: ['Menu 1 and the reservation number.', '7 at the bottom is Block/Unblock.', 'Type a room, or leave it blank to find the closest open one.'],
    SPLIT: ['Menu 4 shows the chart. Find who is in the way.', 'Unblock the stay in the way: U and its number.', 'Block each stay into one unit: B, number, unit.'],
    OVERBOOK: ['Menu 4: the red nights are sold twice.', 'Move one of the two: B, its number, an open unit.', 'A bigger unit is fine.'],
    WRONGWEEK: ['Menu 1 and the reservation number.', '1, your initials and code, then the new start date.', 'If the room dropped off, 7 to block another.'],
    PAYMENT: ['Menu 13 and the account number.', 'P on the week line, type the amount, Enter.'],
    ADDRESS: ['Menu 13 and the account number.', 'F6 unlocks the address. Type over it, Enter.'],
    OWNERBOOK: ['Menu 13 and the account number (F2 finds a name).', 'D beside the floating week.', 'Enter the date, then 1 beside an open unit.', 'Type your initials and code, Enter.'],
    NOTE: ['Menu 13 and the account number.', 'N on the week line, then F1.', 'Your initials, your code, the note, Enter.'],
    CANCEL: ['Menu 1 and the reservation number.', '10 cancels it. Type 10 again to confirm.'],
    ESCROW: ['Menu 13 and the account. O shows the rental, and N shows what it brought in.', 'The agreement gives the company 10%. Explain it, then F1 in N to note that you did.', 'Or tell them no. The agreement stands.'],
    BULKBANK: ['Menu 2 for each week on the list. One reservation each.', 'Refer OWNER, code BB, 7 nights, and the resort account in Conf/Acct.', 'Block the room on the list. Yes, every one by hand.'],
    BANKUSE: ['Menu 3, then F7 for the bulk bank.', 'Put 1 beside an open BB week and type their account.', 'If the bank is all given out, tell them no.'],
    COLLECT: ['Menu 13 and the account number.', 'It is in collections. The desk cannot take money or book weeks on it.', 'C on the week line shows the agency and the number to give them.'],
    BONUS: ['Menu 13 and the account number.', 'D beside any week, then the date and nights.', '2 beside an open unit books it as bonus time, half the nightly rate.'],
    BADRATE: ['Menu 1 and the reservation number.', '1, your initials and code, then type over the rate.'],
    CONFIRM: ['Menu 1 and the reservation number.', '2 to add the email address.', '3 to open the payment part. Confirmation 2 sends it by email.'],
    REPAIR: ['Move anyone booked in those nights to another unit first (menu 4).', 'Menu 6: unit, first night, nights, Enter.'],
    CHECKIN: ['Menu 8 lists today\'s arrivals.', 'C beside the name, Enter. Several at once is fine.', 'Unit not clean? Menu 11 puts it first in line.'],
  };

  G.DATA = { LAST, FIRST, STREET, CITY, RESORTS, TYPES, TYPENAME, MARKET, UPGRADES, AGENCY, CODES, RATEFOR, REFER, STAFF, OLDNOTES, THANKS, DALE, HOW };
})(globalThis);
