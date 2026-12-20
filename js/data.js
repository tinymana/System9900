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
    PDC: { name: 'PELICAN DUNES CLUB', place: 'ON THE BEACH', units: '101ST 102ST 103ST 104ST 201:1B 202:1B 203:1B 204:1B 205:1B 301:2B 302:2B 303:2B', views: ['GARDEN', 'OCEAN', 'COURTYARD'] },
    LTL: { name: 'LAKE TIMBER LODGE', place: 'IN THE PINES', units: '1:1B 2:1B 3:1B 4:1B 5:1B 6:2B 7:2B 8:2B 9:2B 10:2B', views: ['LAKE', 'FOREST'] },
    SGR: { name: 'SAGUARO RIM VILLAS', place: 'IN THE DESERT', units: '11ST 12ST 13ST 14ST 21:1B 22:1B 23:1B 24:1B 31:2B 32:2B 33:2B 34:2B', views: ['MESA', 'POOL'] },
  };
  const TYPES = ['ST', '1B', '2B'];
  const TYPENAME = { ST: 'studio', '1B': '1-bedroom', '2B': '2-bedroom' };
  const MARKET = { ST: 89, '1B': 129, '2B': 179 };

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
    RENTAL: ['Menu 5 shows which units are open for the dates.', 'Put 1 beside a unit to book it (or use menu 2).', 'Type the name and press Enter.'],
    FLEX: ['Menu 5: try arrival dates in the range until a unit is open for the whole stay.', 'Put 1 beside the unit, type the name, press Enter.'],
    INBOUND: ['Menu 3.', 'Key each guest exactly as it reads on the fax, then press Enter.', 'Pick an open unit from the list on the right.'],
    NOROOM: ['Menu 1 and the reservation number.', '7 at the bottom is Block/Unblock.', 'Type a room, or leave it blank to find the closest open one.'],
    SPLIT: ['Menu 4 shows the chart. Find who is in the way.', 'Unblock the stay in the way: U and its number.', 'Block each stay into one unit: B, number, unit.'],
    OVERBOOK: ['Menu 4: the red nights are sold twice.', 'Move one of the two: B, its number, an open unit.', 'A bigger unit is fine.'],
    WRONGWEEK: ['Menu 1 and the reservation number.', 'F2 to change the arrival date, then Enter.', 'If the room dropped off, 7 to block another.'],
    PAYMENT: ['Menu 13 and the account number.', 'P on the week line, type the amount, Enter.'],
    ADDRESS: ['Menu 13 and the account number.', 'F2 unlocks the address. Type over it, Enter.'],
    OWNERBOOK: ['Menu 13 and the account number (F2 finds a name).', 'A beside the floating week.', 'Enter the date, then 1 beside an open unit.'],
    BANK: ['Menu 13 and the account number.', 'B beside the open week, pick the company, Enter.'],
    AGREE: ['Menu 13 and the account number.', 'R beside the open week, answer Y, Enter.'],
    NOTE: ['Menu 13 and the account number.', 'N on the week line, type the note, Enter.'],
    CANCEL: ['Menu 1 and the reservation number.', 'F10 cancels it. Press F10 again to confirm.'],
    REPAIR: ['Move anyone booked in those nights to another unit first (menu 4).', 'Menu 6: unit, first night, nights, Enter.'],
    CHECKIN: ['Menu 8 lists today\'s arrivals.', 'C beside the name, Enter. Several at once is fine.', 'Unit not clean? Menu 11 puts it first in line.'],
  };

  G.DATA = { LAST, FIRST, STREET, CITY, RESORTS, TYPES, TYPENAME, MARKET, UPGRADES, THANKS, DALE, HOW };
})(globalThis);
