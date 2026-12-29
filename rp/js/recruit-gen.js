// ============================================================
// Generated recruits.
//
// Every recruiting class is filled out to a top 250. The recruiting sheet
// comes first: its players keep their order, their profiles and their
// commitments. Generated prospects fill in around them, ranked by talent,
// so a strong generated player can land in the top 25 and the back of the
// class is his alone.
//
// Each class has a fixed pool of 250 generated prospects, built from the
// class year alone. Adding a player to the sheet moves generated players
// down (and the last ones off the list); it never renames or replaces
// them. The Recruiting page, the NCAA RP and the Draft RP all build the
// same pool, so everyone sees the same players.
//
// Generated rows look exactly like sheet rows (same columns), so every
// page reads them without knowing the difference. Each carries
// generated = "TRUE" for the admin pages.
// ============================================================
(function (root) {
  const SLOTS = 250, POOL = 250;
  // Changing the generation resets every generated player (new names,
  // new pools); the sheet is untouched.
  const GEN = 'g2';
  // A class can also be reset on its own from the recruiting admin: each
  // reset is counted per class (official/recruit_gen in Firestore), and
  // the count goes into that class's seed.
  let RESETS = {};
  function setResets(map) {
    RESETS = {};
    Object.entries(map || {}).forEach(([y, n]) => { if (/^\d{4}$/.test(y) && Number(n) > 0) RESETS[y] = Math.floor(Number(n)); });
  }
  const getResets = () => ({ ...RESETS });
  const genOf = year => (RESETS[String(year)] ? `${GEN}.${RESETS[String(year)]}` : GEN);

  function hash(str) {
    let h = 2166136261;
    const s = String(str);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rngFor(key) {
    let a = hash(key) || 1;
    return () => {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const gauss = rng => (rng() + rng() + rng() - 1.5) / 0.5;
  // No generated player is rated above 95: anything higher is the sheet's
  // to hand out.
  const GEN_MAX = 95;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const pick = (arr, rng) => arr[Math.floor(rng() * arr.length) % arr.length];
  const r1 = v => Math.round(v * 10) / 10;
  const pct = v => `${r1(v).toFixed(1)}%`;

  const US = new Set(('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM ' +
    'NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY').split(' '));

  // Recruiting-scale rating by final rank: where a normal class sits, with
  // its #1 at `top`. How good a class's best player is sets the whole top
  // of the class; the back of the top 250 looks the same every year.
  function curveFor(top) {
    const pts = [[1, top], [5, top - 2.6], [25, 89.5 + (top - 97) * 0.45], [50, 86.5 + (top - 97) * 0.25], [100, 83 + (top - 97) * 0.1], [250, 76.5]];
    return rank => {
      const x = Math.log(Math.max(1, rank));
      for (let i = 1; i < pts.length; i++) {
        const [r0, v0] = pts[i - 1], [r1_, v1] = pts[i];
        if (rank <= r1_) return v0 + (v1 - v0) * (x - Math.log(r0)) / (Math.log(r1_) - Math.log(r0));
      }
      return pts[pts.length - 1][1] - (rank - 250) * 0.03;
    };
  }
  const curve = curveFor(97);

  // A class's #1: what the ranking committee projects the best player in
  // the class to be. Most classes top out at 96 or 97; a 99 comes along
  // once in a long while.
  //   99 generational · 98 can't-miss · 97 All-NBA · 96 All-Star · 95 potential All-Star · 94 strong starter
  function classTop(year) {
    const x = rngFor(`${genOf(year)}|class-top|${year}`)();
    return x < 0.04 ? 99 : x < 0.17 ? 98 : x < 0.45 ? 97 : x < 0.75 ? 96 : x < 0.93 ? 95 : 94;
  }
  const PROJECTIONS = [
    [99, 'Generational talent'], [98, "Can't-miss talent"], [97, 'Projects as an All-NBA player'], [96, 'All-Star projection'],
    [95, 'Potential All-Star'], [94, 'Projects as a strong NBA starter'], [92, 'NBA rotation projection'], [90, 'NBA prospect'],
    [86, 'High-major starter'], [80, 'High-major contributor'], [75, 'Mid-major starter'], [70, 'Low-major contributor']
  ];
  function projectionFor(rating) {
    const r = Math.round(Number(rating));
    if (!r) return '';
    const hit = PROJECTIONS.find(([min]) => r >= min);
    return hit ? hit[1] : '';
  }

  // Stars come from the rating, never from chance: 90+ is a 5-star, 80+ a
  // 4-star, 70+ a 3-star. Below 70 a player is unranked.
  const starsFor = rating => { const r = Math.round(Number(rating)); return r >= 90 ? 5 : r >= 80 ? 4 : r >= 70 ? 3 : 0; };

  // ---------- schools ----------
  // Every real school the sheet or the generator uses, with its city first
  // and then the towns around it. A US player's hometown is always his
  // school's city or one nearby.
  // [name, circuit, towns, other spellings]
  // Circuits: E = EYBL Scholastic, O = Overtime Elite, G = Grind Session,
  // N = NEPSAC, X = another national prep programme, '' = a local school.
  const SCHOOL_ROWS = [
    // EYBL Scholastic (2026-27)
    ['AZ Compass', 'E', 'Chandler, AZ;Phoenix, AZ;Mesa, AZ;Gilbert, AZ', 'AZ Compass Prep|Arizona Compass Prep|Compass Prep'],
    ['CIA Bella Vista', 'E', 'Phoenix, AZ;Scottsdale, AZ;Glendale, AZ', 'Bella Vista Prep|Bella Vista'],
    ['Dream City Christian', 'E', 'Glendale, AZ;Phoenix, AZ;Peoria, AZ', 'Dream City'],
    ['Faith Family Academy', 'E', 'Dallas, TX;Oak Cliff, TX;DeSoto, TX', 'Faith Family'],
    ['Iowa United Prep', 'E', 'Des Moines, IA;West Des Moines, IA;Ankeny, IA', 'Iowa United'],
    ['La Lumiere', 'E', 'La Porte, IN;Michigan City, IN;South Bend, IN', ''],
    ['Long Island Lutheran', 'E', 'Brookville, NY;Long Island, NY;Hempstead, NY;Queens, NY', 'LUHI|LuHi (Long Island Lutheran)'],
    ["Master's Academy", 'E', 'Stow, MA;Hudson, MA;Marlborough, MA;Worcester, MA', "Master's Academy International|Masters Academy"],
    ['Monarch Academy', 'E', 'Wichita, KS;Derby, KS;Andover, KS', ''],
    ['Montverde Academy', 'E', 'Montverde, FL;Clermont, FL;Winter Garden, FL;Orlando, FL', 'Montverde'],
    ['Oak Hill Academy', 'E', 'Mouth of Wilson, VA;Galax, VA;Marion, VA;Abingdon, VA', 'Oak Hill'],
    ['Tennessee Collegiate Academy', 'E', 'Memphis, TN;Germantown, TN;Collierville, TN', ''],
    ['The St. James', 'E', 'Springfield, VA;Alexandria, VA;Fairfax, VA;Burke, VA', 'The St. James Academy|St. James'],
    ['Veritas Academy', 'E', 'Santa Fe Springs, CA;Whittier, CA;Norwalk, CA', 'Veritas'],
    ['Wasatch Academy', 'E', 'Mt. Pleasant, UT;Ephraim, UT;Spanish Fork, UT', 'Wasatch'],
    // Overtime Elite (2026-27)
    ['Dynamic Prep', 'O', 'Irving, TX;Dallas, TX;Grand Prairie, TX', ''],
    ['Calvary Christian', 'O', 'Fort Lauderdale, FL;Pompano Beach, FL;Plantation, FL', ''],
    ['Southeastern Prep', 'O', 'Altamonte Springs, FL;Orlando, FL;Sanford, FL', ''],
    ['Columbus', 'O', 'Miami, FL;Hialeah, FL;Kendall, FL;Homestead, FL', 'Christopher Columbus'],
    ['Woodstock Academy', 'O', 'Woodstock, CT;Putnam, CT;Pomfret, CT', ''],
    ['Coronado', 'O', 'Henderson, NV;Las Vegas, NV;Boulder City, NV', ''],
    ['Moravian Prep', 'O', 'Hudson, NC;Hickory, NC;Lenoir, NC', ''],
    ['Overtime Elite', 'O', 'Atlanta, GA;Marietta, GA;Decatur, GA', 'OTE'],
    // The Grind Session
    ['Prolific Prep', 'G', 'Fort Lauderdale, FL;Davie, FL;Plantation, FL;Hollywood, FL', ''],
    ['Utah Prep', 'G', 'Hurricane, UT;St. George, UT;Washington, UT', ''],
    ['DME Academy', 'G', 'Daytona Beach, FL;Port Orange, FL;Ormond Beach, FL', ''],
    ['Link Academy', 'G', 'Branson, MO;Springfield, MO;Nixa, MO', 'Link'],
    ['Combine Academy', 'G', 'Lincolnton, NC;Charlotte, NC;Gastonia, NC', ''],
    ['Mt. Zion Prep', 'G', 'Baltimore, MD;Lanham, MD;Bowie, MD', 'Mt Zion Prep'],
    ['Western Reserve Academy', 'G', 'Hudson, OH;Akron, OH;Stow, OH', ''],
    ['Winston-Salem Christian', 'G', 'Winston-Salem, NC;Greensboro, NC;Kernersville, NC', 'Winston Salem Christian'],
    ['Hamilton Heights', 'G', 'Chattanooga, TN;Hixson, TN;Cleveland, TN', ''],
    ['Clinton Grace Christian', 'G', 'Upper Marlboro, MD;Clinton, MD;Waldorf, MD', 'Grace Christian'],
    ['Huntington Prep', 'G', 'Huntington, WV;Charleston, WV;Ashland, KY', ''],
    ['Southern California Academy', 'G', 'Castaic, CA;Santa Clarita, CA;Los Angeles, CA', 'SoCal Academy'],
    // NEPSAC
    ['Brewster Academy', 'N', 'Wolfeboro, NH;Rochester, NH;Laconia, NH', 'Brewster'],
    ['Vermont Academy', 'N', 'Saxtons River, VT;Bellows Falls, VT;Brattleboro, VT', ''],
    ['St. Thomas More', 'N', 'Oakdale, CT;Norwich, CT;New London, CT', ''],
    ['New Hampton School', 'N', 'New Hampton, NH;Plymouth, NH;Meredith, NH', 'New Hampton'],
    ['Newman School', 'N', 'Boston, MA;Cambridge, MA;Brookline, MA', 'Newman'],
    ['Cushing Academy', 'N', 'Ashburnham, MA;Fitchburg, MA;Gardner, MA', 'Cushing'],
    ['South Kent School', 'N', 'South Kent, CT;New Milford, CT;Danbury, CT', 'South Kent'],
    ['Bridgton Academy', 'N', 'North Bridgton, ME;Bridgton, ME;Portland, ME', ''],
    ['Worcester Academy', 'N', 'Worcester, MA;Shrewsbury, MA;Auburn, MA', ''],
    // Other national programmes
    ['IMG Academy', 'X', 'Bradenton, FL;Sarasota, FL;Palmetto, FL', 'IMG'],
    ['Sierra Canyon', 'X', 'Chatsworth, CA;Northridge, CA;Calabasas, CA;Los Angeles, CA', ''],
    ['Sunrise Christian', 'X', 'Bel Aire, KS;Wichita, KS;Andover, KS', 'Sunrise Christian Academy'],
    ['Spire Academy', 'X', 'Geneva, OH;Ashtabula, OH;Mentor, OH', 'Spire'],
    ['Hillcrest Prep', 'X', 'Phoenix, AZ;Tempe, AZ;Scottsdale, AZ', ''],
    ['DeMatha Catholic', '', 'Hyattsville, MD;Washington, DC;Silver Spring, MD;Bowie, MD', 'DeMatha'],
    ['Paul VI', '', 'Chantilly, VA;Fairfax, VA;Centreville, VA;Manassas, VA', ''],
    // Local schools
    ["St. John's College High School", '', 'Washington, DC;Silver Spring, MD;Chevy Chase, MD', ''],
    ['Gonzaga College HS', '', 'Washington, DC;Bethesda, MD;Silver Spring, MD', 'Gonzaga Prep'],
    ['St. Frances Academy', '', 'Baltimore, MD;Towson, MD', ''],
    ['Dunbar', '', 'Baltimore, MD', ''],
    ['Parkville', '', 'Parkville, MD;Baltimore, MD', ''],
    ['Duncanville', '', 'Duncanville, TX;Dallas, TX;DeSoto, TX;Cedar Hill, TX', ''],
    ['DeSoto', '', 'DeSoto, TX;Dallas, TX;Lancaster, TX', ''],
    ['Kimball', '', 'Dallas, TX', ''],
    ['Highland Park', '', 'Dallas, TX;University Park, TX', ''],
    ['Plano', '', 'Plano, TX;Richardson, TX', ''],
    ['Allen', '', 'Allen, TX;Plano, TX;McKinney, TX', 'Allen High School'],
    ['Lubbock', '', 'Lubbock, TX', ''],
    ['Waco', '', 'Waco, TX', ''],
    ['Katy', '', 'Katy, TX;Houston, TX', ''],
    ['North Shore', '', 'Houston, TX;Galena Park, TX', ''],
    ['Houston Christian', '', 'Houston, TX;Spring, TX', ''],
    ['St. Thomas', '', 'Houston, TX;Bellaire, TX', 'St Thomas'],
    ['San Antonio Christian', '', 'San Antonio, TX', ''],
    ['Westlake', '', 'Austin, TX;West Lake Hills, TX', ''],
    ['Simeon', '', 'Chicago, IL', ''],
    ['Whitney Young', '', 'Chicago, IL', ''],
    ['Kenwood', '', 'Chicago, IL', ''],
    ['Joliet', '', 'Joliet, IL;Plainfield, IL', ''],
    ['Centralia', '', 'Centralia, IL;Mt. Vernon, IL', ''],
    ['McEachern', '', 'Powder Springs, GA;Marietta, GA;Mableton, GA;Austell, GA', ''],
    ['Wheeler', '', 'Marietta, GA;Atlanta, GA;Smyrna, GA', ''],
    ['Grayson', '', 'Loganville, GA;Lawrenceville, GA;Snellville, GA', ''],
    ['Pebblebrook', '', 'Mableton, GA;Atlanta, GA;Austell, GA', ''],
    ['Newton', '', 'Covington, GA;Conyers, GA', ''],
    ['Pace Academy', '', 'Atlanta, GA;Sandy Springs, GA', ''],
    ['Campbell', '', 'Fairburn, GA;Union City, GA;Atlanta, GA', ''],
    ['Westside', '', 'Augusta, GA', ''],
    ['Carver', '', 'Columbus, GA', ''],
    ['Howard', '', 'Macon, GA', ''],
    ['Savannah Early College', '', 'Savannah, GA;Pooler, GA', ''],
    ['Greenforest', '', 'Decatur, GA;Atlanta, GA', ''],
    ['Milton', '', 'Milton, GA;Alpharetta, GA;Roswell, GA', ''],
    ['Milton Academy', '', 'Milton, MA;Boston, MA;Quincy, MA', ''],
    ['Mater Dei', '', 'Santa Ana, CA;Orange, CA;Irvine, CA;Anaheim, CA', ''],
    ['St. John Bosco', '', 'Bellflower, CA;Lakewood, CA;Long Beach, CA', ''],
    ['Harvard-Westlake', '', 'Studio City, CA;Los Angeles, CA;Sherman Oaks, CA', ''],
    ['Notre Dame', '', 'Sherman Oaks, CA;Los Angeles, CA;Van Nuys, CA', ''],
    ['Birmingham', '', 'Van Nuys, CA;Los Angeles, CA', ''],
    ['Centennial', '', 'Corona, CA;Riverside, CA;Eastvale, CA', ''],
    ['Compton', '', 'Compton, CA;Los Angeles, CA', ''],
    ['Long Beach Poly', '', 'Long Beach, CA', ''],
    ["Bishop O'Dowd", '', 'Oakland, CA;Berkeley, CA', ''],
    ['Archbishop Mitty', '', 'San Jose, CA;Santa Clara, CA', ''],
    ['Oak Grove', '', 'San Jose, CA', ''],
    ['Torrey Pines', '', 'San Diego, CA;Del Mar, CA;Encinitas, CA', 'Torret Pines'],
    ['San Marcos', '', 'San Marcos, CA;Vista, CA;Escondido, CA', ''],
    ["St. Joseph's", '', 'San Marcos, CA;San Diego, CA', ''],
    ['El Camino', '', 'Oceanside, CA;Vista, CA', ''],
    ['Bishop Gorman', '', 'Las Vegas, NV;Henderson, NV;North Las Vegas, NV', ''],
    ['Findlay Prep', '', 'Henderson, NV;Las Vegas, NV', ''],
    ['Canyon International', '', 'Las Vegas, NV', ''],
    ['Rainier Beach', '', 'Seattle, WA;Renton, WA', ''],
    ['Garfield', '', 'Seattle, WA', ''],
    ["O'Dea", '', 'Seattle, WA', ''],
    ['Ballard', '', 'Seattle, WA', ''],
    ['West Seattle', '', 'Seattle, WA', ''],
    ['Central Valley', '', 'Spokane Valley, WA;Spokane, WA;Liberty Lake, WA', ''],
    ['Spokane', '', 'Spokane, WA', ''],
    ['Oak Ridge', '', 'Orlando, FL;Kissimmee, FL', ''],
    ['West Oaks Academy', 'G', 'Orlando, FL;Ocoee, FL;Winter Garden, FL', ''],
    ['The Rock', 'X', 'Gainesville, FL;Ocala, FL', ''],
    ['The Bolles School', '', 'Jacksonville, FL;Orange Park, FL', 'The Bolles'],
    ['St. Thomas Aquinas', '', 'Fort Lauderdale, FL;Sunrise, FL;Plantation, FL', 'St Thomas Aquinas'],
    ['Pro Prep Florida', 'X', 'Orlando, FL;Kissimmee, FL', ''],
    ['Roman Catholic', '', 'Philadelphia, PA', ''],
    ['Archbishop Ryan', '', 'Philadelphia, PA;Bensalem, PA', ''],
    ['Imhotep Charter', '', 'Philadelphia, PA', ''],
    ['St. Joseph', '', 'Philadelphia, PA;Conshohocken, PA', ''],
    ['Westtown School', '', 'West Chester, PA;Philadelphia, PA;Chester, PA', 'Westtown'],
    ['Camden', '', 'Camden, NJ;Pennsauken, NJ;Cherry Hill, NJ', ''],
    ['Roselle Catholic', '', 'Roselle, NJ;Elizabeth, NJ;Newark, NJ;Linden, NJ', ''],
    ['Don Bosco', '', 'Ramsey, NJ;Paterson, NJ', ''],
    ['Archbishop Stepinac', '', 'White Plains, NY;Yonkers, NY;Mount Vernon, NY', ''],
    ['Lincoln', '', 'Brooklyn, NY', ''],
    ['Christ the King', '', 'Queens, NY;Brooklyn, NY', ''],
    ['Cardinal Hayes', '', 'Bronx, NY;Harlem, NY', ''],
    ['St. Raymond', '', 'Bronx, NY', ''],
    ['Albany', '', 'Albany, NY;Troy, NY;Schenectady, NY', ''],
    ['La Salle Academy', '', 'Providence, RI;Cranston, RI', ''],
    ['Providence Day', '', 'Charlotte, NC;Matthews, NC', ''],
    ['North Mecklenburg', '', 'Huntersville, NC;Charlotte, NC;Cornelius, NC', ''],
    ['Independence', '', 'Charlotte, NC;Mint Hill, NC', ''],
    ['Hickory Ridge', '', 'Harrisburg, NC;Concord, NC;Charlotte, NC', ''],
    ['Lake Norman Christian', '', 'Huntersville, NC;Mooresville, NC;Cornelius, NC', ''],
    ['Cardinal Gibbons', '', 'Raleigh, NC;Cary, NC', ''],
    ['Word of God', '', 'Raleigh, NC;Durham, NC;Garner, NC', 'Word of God Christian'],
    ['Greensboro Day', '', 'Greensboro, NC;High Point, NC', ''],
    ['Legacy Early College', 'X', 'Greenville, SC;Mauldin, SC;Spartanburg, SC', 'Legacy Early'],
    ['Lexington', '', 'Lexington, SC;Columbia, SC', ''],
    ['Dorman', '', 'Spartanburg, SC;Roebuck, SC', ''],
    ['Mountain Brook', '', 'Mountain Brook, AL;Birmingham, AL;Vestavia Hills, AL', ''],
    ['Baton Rouge High', '', 'Baton Rouge, LA', ''],
    ['Jackson Prep', '', 'Flowood, MS;Jackson, MS;Brandon, MS', ''],
    ['Richland', '', 'Richland, MS;Jackson, MS;Pearl, MS', ''],
    ['Memphis East', '', 'Memphis, TN', ''],
    ['Briarcrest Christian', 'G', 'Eads, TN;Memphis, TN;Collierville, TN', ''],
    ['Brentwood Academy', '', 'Brentwood, TN;Nashville, TN;Franklin, TN', ''],
    ['Trinity', '', 'Louisville, KY;St. Matthews, KY', ''],
    ["St. Christopher's", '', 'Richmond, VA;Henrico, VA', ''],
    ['North Little Rock', '', 'North Little Rock, AR;Little Rock, AR', ''],
    ['Bryant', '', 'Bryant, AR;Benton, AR;Little Rock, AR', ''],
    ['Millard North', '', 'Omaha, NE', ''],
    ['Omaha Central', '', 'Omaha, NE', ''],
    ['Omaha North', '', 'Omaha, NE', ''],
    ['Omaha', '', 'Omaha, NE;Bellevue, NE', ''],
    ['Concordia', '', 'Omaha, NE', ''],
    ['Bellevue West', '', 'Bellevue, NE;Omaha, NE;Papillion, NE', ''],
    ['Des Moines', '', 'Des Moines, IA;West Des Moines, IA', ''],
    ['Ames', '', 'Ames, IA;Ankeny, IA', ''],
    ['Cedar Falls', '', 'Cedar Falls, IA;Waterloo, IA', ''],
    ['Eastland', '', 'Groveport, OH;Columbus, OH;Reynoldsburg, OH', ''],
    ['St. Vincent-St. Mary', '', 'Akron, OH;Canton, OH;Barberton, OH', ''],
    ['St. Edward', '', 'Lakewood, OH;Cleveland, OH', ''],
    ['St. Ignatius', '', 'Cleveland, OH;Lakewood, OH', ''],
    ['Shaker Heights', '', 'Shaker Heights, OH;Cleveland, OH', ''],
    ['Archbishop Moeller', '', 'Cincinnati, OH;Loveland, OH;Mason, OH', 'Moeller'],
    ['St. Xavier', '', 'Cincinnati, OH', ''],
    ['Sycamore', '', 'Cincinnati, OH;Blue Ash, OH', ''],
    ['Centerville', '', 'Centerville, OH;Dayton, OH;Kettering, OH', ''],
    ['Cathedral', '', 'Indianapolis, IN;Lawrence, IN', ''],
    ['Lawrence North', '', 'Indianapolis, IN;Lawrence, IN;Fishers, IN', ''],
    ['Siam Prep', '', 'Indianapolis, IN', ''],
    ['Carmel', '', 'Carmel, IN;Indianapolis, IN;Westfield, IN', ''],
    ['Kokomo', '', 'Kokomo, IN', ''],
    ['South Bend', '', 'South Bend, IN;Mishawaka, IN', ''],
    ['New Albany', '', 'New Albany, IN;Jeffersonville, IN', ''],
    ['Detroit Renaissance', '', 'Detroit, MI', ''],
    ["St. Mary's Prep", '', 'Orchard Lake, MI;Detroit, MI;Pontiac, MI', ''],
    ['Ypsilanti', '', 'Ypsilanti, MI;Ann Arbor, MI', ''],
    ['Wayne Memorial', '', 'Wayne, MI;Westland, MI;Detroit, MI', ''],
    ['Grand Rapids Christian', '', 'Grand Rapids, MI;Kentwood, MI', ''],
    ['Wisconsin Lutheran', '', 'Milwaukee, WI;Wauwatosa, WI', ''],
    ['Nicolet', '', 'Glendale, WI;Milwaukee, WI', ''],
    ['Hopkins', '', 'Minnetonka, MN;Minneapolis, MN;Hopkins, MN', ''],
    ['Minnehaha Academy', '', 'Minneapolis, MN;St. Paul, MN', ''],
    ['Apple Valley', '', 'Apple Valley, MN;Burnsville, MN;Eagan, MN', ''],
    ['Sioux Falls Christian', '', 'Sioux Falls, SD', ''],
    ['Chaminade', '', 'St. Louis, MO;Creve Coeur, MO', ''],
    ['Vashon', '', 'St. Louis, MO', ''],
    ['Marionville', '', 'Marionville, MO;Springfield, MO', ''],
    ['Norman North', '', 'Norman, OK;Oklahoma City, OK', ''],
    ['Oklahoma Christian', '', 'Edmond, OK;Oklahoma City, OK', ''],
    ['Tuttle', '', 'Tuttle, OK;Oklahoma City, OK', ''],
    ['Bozeman', '', 'Bozeman, MT;Belgrade, MT', ''],
    ['Billings', '', 'Billings, MT', ''],
    ['Central', '', 'Phoenix, AZ', ''],
    ['Central', '', 'Salt Lake City, UT', ''],
    ['Perry', '', 'Gilbert, AZ;Chandler, AZ', ''],
    ['Cactus Canyon', '', 'Phoenix, AZ;Mesa, AZ', ''],
    ['Orem', '', 'Orem, UT;Provo, UT', ''],
    ['Smoky Hill', '', 'Aurora, CO;Centennial, CO', ''],
    ['Aurora', '', 'Aurora, CO;Denver, CO', ''],
    ['Meridian', '', 'Meridian, ID;Boise, ID;Nampa, ID', ''],
    ['Meridian', '', 'Meridian, MS', ''],
    ['Jefferson', '', 'Portland, OR', ''],
    ['Jefferson', '', 'Daly City, CA;San Francisco, CA', ''],
    ['Grant', '', 'Portland, OR', ''],
    ['West Linn', '', 'West Linn, OR;Portland, OR;Lake Oswego, OR', ''],
    ['Tualatin', '', 'Tualatin, OR;Tigard, OR;Portland, OR', 'Tualitin'],
    ['Crescent Valley', '', 'Corvallis, OR;Albany, OR', ''],
    ['Palmer', '', 'Palmer, AK;Wasilla, AK', ''],
    ['NW Prep', '', 'Anchorage, AK;Eagle River, AK', '']
  ];
  const schoolKey = n => String(n || '').toLowerCase().replace(/[.'’]/g, '').replace(/\s+(high school|hs)$/, '').replace(/\s+/g, ' ').trim();
  const HS_BY_NAME = new Map();
  const PREPS = SCHOOL_ROWS.map(([name, circuit, towns, other]) => {
    const school = { name, circuit, towns: towns.split(';'), names: [name, ...(other ? other.split('|') : [])] };
    school.names.forEach(n => { const k = schoolKey(n); if (!HS_BY_NAME.has(k)) HS_BY_NAME.set(k, []); HS_BY_NAME.get(k).push(school); });
    return school;
  }).filter(s => s.circuit);
  const stateIn = town => (String(town || '').match(/,\s*([A-Za-z]{2})$/) || [])[1]?.toUpperCase() || '';
  // Two schools can share a name; the state given picks between them.
  function findSchool(name, state, hometown) {
    const list = HS_BY_NAME.get(schoolKey(name));
    if (!list) return null;
    const st = [String(state || '').trim().toUpperCase(), stateIn(hometown)];
    return list.find(s => stateIn(s.towns[0]) === st[0]) || list.find(s => stateIn(s.towns[0]) === st[1]) || list[0];
  }
  const isPrep = name => { const s = findSchool(name); return !!(s && s.circuit); };
  const ACADEMIES = PREPS.flatMap(s => s.names);

  // Where a US player at this school is from: the hometown he already has
  // when it's in the school's area, otherwise the school's city or a town
  // nearby (the same one every time for the same player). Returns null for
  // a school that isn't listed and for players from abroad.
  function hometownFor(schoolName, hometown, name, state) {
    const school = findSchool(schoolName, state, hometown);
    if (!school) return null;
    const current = String(hometown || '').trim();
    const city = t => String(t).split(',')[0].toLowerCase().replace(/[.']/g, '').trim();
    const st = stateIn(current);
    const local = school.towns.find(t => city(t) === city(current) && (!st || stateIn(t) === st));
    if (local) return local;
    // A hometown with no US state on it is somewhere abroad.
    if (current && !/^n\/a$/i.test(current) && !US.has(st)) return null;
    const rng = rngFor(`home|${String(name || '').toLowerCase()}|${school.name}`);
    return rng() < 0.6 ? school.towns[0] : school.towns[1 + Math.floor(rng() * (school.towns.length - 1))] || school.towns[0];
  }

  // Prep schools draw from their part of the country, not just their town:
  // most of a prep's players are from its region, some from anywhere.
  function prepHometown(school, rng) {
    const region = regionOf(stateIn(school.towns[0]));
    const all = ((root.RosterGen && root.RosterGen.HOMETOWNS) || []).filter(t => US.has(stateIn(t)));
    const near = all.filter(t => regionOf(stateIn(t)) === region).concat(school.towns);
    const share = school.circuit === 'O' ? 0.55 : 0.82;       // Overtime Elite recruits nationally
    const pool = rng() < share || !all.length ? near : all;
    return pool[Math.floor(rng() * pool.length) % pool.length];
  }
  const fromAbroad = hometown => {
    const t = String(hometown || '').trim();
    if (!t || /^n\/a$/i.test(t)) return false;
    const tail = t.split(',').pop().trim();
    // "Duncanville" or "Omaha" with no state isn't abroad; "Kyoto, Japan" is.
    if (tail === t || US.has(tail.toUpperCase()) || /^(usa|united states)$/i.test(tail) || tail.length < 2) return false;
    return true;
  };
  // The listed school he means. There are many Central and Trinity Highs:
  // a local school counts only where the state given agrees (a player from
  // abroad has no state to disagree with).
  function listedSchool(name, state, hometown) {
    const school = findSchool(name, state, hometown);
    if (!school || school.circuit) return school;
    const st = stateIn(school.towns[0]);
    const here = [String(state || '').trim().toUpperCase(), stateIn(hometown)];
    // DC, Maryland and Virginia are one metro: a DeMatha kid listed in DC is
    // at the same DeMatha.
    const metro = x => ['DC', 'MD', 'VA'].includes(x);
    return here.includes(st) || (metro(st) && here.some(metro)) || !here.some(x => US.has(x)) ? school : null;
  }
  // For the high-school season (prep-core.js): the prep programs, and the
  // one a player's listed school is.
  const prepSchools = () => PREPS.map(s => ({ name: s.name, circuit: s.circuit, state: stateIn(s.towns[0]) }));
  function prepSchool(name, state, hometown) {
    const s = listedSchool(name, state, hometown);
    return s ? { name: s.name, circuit: s.circuit, state: stateIn(s.towns[0]) } : null;
  }
  // The local high school a player from this town would go to: a listed one
  // there, or the town's own.
  function localSchool(hometown, seed) {
    const st = stateIn(hometown), town = String(hometown || '').split(',')[0].trim();
    if (!US.has(st) || !town) return null;
    const near = [...new Set([...HS_BY_NAME.values()].flat())].filter(s => !s.circuit && stateIn(s.towns[0]) === st && s.towns.some(t => t.split(',')[0].trim().toLowerCase() === town.toLowerCase()));
    const rng = rngFor(`local|${seed}`);
    if (near.length && rng() < 0.6) return { name: near[Math.floor(rng() * near.length)].name, circuit: '', state: st };
    return { name: `${town} High School`, circuit: '', state: st };
  }
  // The state a listed US high school is in, or ''.
  function schoolState(name, state, hometown) {
    const school = listedSchool(name, state, hometown);
    const st = school ? stateIn(school.towns[0]) : '';
    return US.has(st) ? st : '';
  }

  // ---------- who goes to prep school ----------
  const CIRCUIT_WEIGHT = { E: 3, O: 2.4, G: 1.6, N: 1, X: 0.7 };
  const SCHOOL_CAP = 5;                     // top-100 players at one school
  // The programs the very best players team up at. Every four classes or so
  // two of them are the place to be, and a run of classes stacks up there
  // (Montverde's 2024 team started five 5-stars, with more on the bench).
  const POWERS = ['Montverde Academy', 'Prolific Prep', 'AZ Compass', 'Link Academy', 'Long Island Lutheran', 'IMG Academy', 'La Lumiere',
    'CIA Bella Vista', 'Columbus', 'Oak Hill Academy', 'Dynamic Prep', 'Wasatch Academy', 'Sunrise Christian', 'Overtime Elite', 'Brewster Academy'];
  function powersOf(year) {
    const era = Math.floor(year / 4), rng = rngFor(`powers|${era}`);
    const pool = POWERS.slice(0, 9), out = [];
    while (out.length < 2) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    return out;
  }
  // One class in five or so is a true super team: up to eight of its top 100.
  const superClass = year => rngFor(`super|${year}`)() < 0.2;
  // A prep school for a generated prospect, skipping any that's full.
  function prepFor(rng, counts, slot, year) {
    const top100 = slot <= 100, [first, second] = powersOf(year), big = superClass(year);
    const cap = s => (big && s.name === first ? 8 : SCHOOL_CAP);
    const open = PREPS.filter(s => !top100 || (counts.get(s.name) || 0) < cap(s));
    const pull = slot <= 30 ? (big ? [30, 10] : [17, 11]) : slot <= 60 ? [5, 3] : [1.5, 1.5];
    const known = slot <= 30 ? 2.6 : slot <= 60 ? 1.7 : 1.1;
    const weight = s => CIRCUIT_WEIGHT[s.circuit] * (s.name === first ? pull[0] : s.name === second ? pull[1] : POWERS.includes(s.name) ? known : 1);
    let r = rng() * open.reduce((n, s) => n + weight(s), 0);
    for (const s of open) { r -= weight(s); if (r <= 0) return s; }
    return open[open.length - 1];
  }
  // Which of the open places in a class go to prep players, so that with
  // the sheet's own players about half the top 100 (and 50-65% of the top
  // 25) are at prep schools.
  function prepPlaces(year, open, sheetAtPrep) {
    const rng = rngFor(`${genOf(year)}|preps|${year}`);
    const want25 = 13 + Math.floor(rng() * 4);        // 13-16 of 25
    const want100 = 48 + Math.floor(rng() * 6);       // 48-53 of 100
    const order = new Map(open.map(s => [s, rng()]));
    const places = new Set();
    const give = (slots, n) => slots.sort((a, b) => order.get(a) - order.get(b)).slice(0, Math.max(0, n)).forEach(s => places.add(s));
    give(open.filter(s => s <= 25), want25 - sheetAtPrep.filter(s => s <= 25).length);
    const already = sheetAtPrep.filter(s => s <= 100).length + places.size;
    give(open.filter(s => s > 25 && s <= 100), want100 - already);
    open.filter(s => s > 100).forEach(s => { if (order.get(s) < (s <= 175 ? 0.3 : 0.2)) places.add(s); });
    return places;
  }
  // Everyone else is at a local school. A made-up name that lands on a
  // national programme is swapped for a plain one, and "Prep"/"Academy"
  // are dropped so it doesn't read as a prep school.
  const NAMED_ACADEMIES = ['IMG Academy', 'Montverde Academy', 'Oak Hill Academy', 'Sierra Canyon', 'Prolific Prep', 'La Lumiere',
    'Link Academy', 'Brewster Academy', 'Sunrise Christian Academy', 'AZ Compass Prep', 'Wasatch Academy', 'Dream City Christian',
    'Southern California Academy', 'Perkiomen School', 'The Patrick School', 'Paul VI', 'DeMatha Catholic', 'Bishop Gorman',
    'Huntington Prep', 'Combine Academy', 'Hillcrest Prep', 'Putnam Science Academy', 'Notre Dame Prep', 'Wasatch Academy',
    'Legacy Early College', 'Grace Christian', 'Arizona Compass Prep', 'Overtime Elite', 'Word of God Christian', 'Napa Christian',
    'Bella Vista Prep', "St. Benedict's Prep", 'Gonzaga College HS', 'Findlay Prep', 'Brookwood Prep', 'Greensboro Day'];
  const localSchoolName = hs => (NAMED_ACADEMIES.includes(hs) || isPrep(hs) ? 'Central High School' : hs).replace(/ (Prep|Academy)$/, ' High School');

  // ---------- international prospects ----------
  const COUNTRY = {
    Canada: 'CAN', Nigeria: 'NGR', Australia: 'AUS', Serbia: 'SRB', France: 'FRA', Germany: 'GER', Senegal: 'SEN', Lithuania: 'LTU',
    Spain: 'ESP', Cameroon: 'CMR', Croatia: 'CRO', Mali: 'MLI', 'South Sudan': 'SSD', 'Dominican Republic': 'DOM', 'Puerto Rico': 'PUR',
    Slovenia: 'SLO', Latvia: 'LAT', Italy: 'ITA', Greece: 'GRE', Turkey: 'TUR', Finland: 'FIN', Sweden: 'SWE', England: 'GBR',
    Brazil: 'BRA', Netherlands: 'NED', Belgium: 'BEL', Argentina: 'ARG', Israel: 'ISR', 'DR Congo': 'COD'
  };
  const PROVINCE = /,\s*(ON|QC|BC|AB|MB|NS|SK)$/;
  function countryOf(hometown) {
    if (PROVINCE.test(hometown)) return 'Canada';
    if (/, AUS$/.test(hometown)) return 'Australia';
    const m = hometown.match(/,\s*([^,]+)$/);
    return m ? m[1].trim() : '';
  }
  // Pro clubs and youth programmes an overseas prospect plays for.
  const CLUBS = {
    Serbia: ['Partizan', 'Crvena Zvezda', 'Mega Basket'], Croatia: ['Cibona', 'Split'], Slovenia: ['Cedevita Olimpija', 'Krka'],
    Spain: ['Real Madrid', 'FC Barcelona', 'Joventut Badalona', 'Valencia Basket'], France: ['ASVEL', 'Paris Basketball', 'AS Monaco', 'Cholet Basket'],
    Germany: ['Bayern Munich', 'Alba Berlin', 'ratiopharm Ulm'], Lithuania: ['Zalgiris Kaunas', 'Rytas Vilnius'], Latvia: ['VEF Riga'],
    Turkey: ['Fenerbahce', 'Anadolu Efes'], Greece: ['Olympiacos', 'Panathinaikos'], Italy: ['Olimpia Milano', 'Virtus Bologna'],
    Australia: ['Perth Wildcats', 'Melbourne United', 'Sydney Kings', 'Brisbane Bullets', 'Adelaide 36ers', 'Tasmania JackJumpers', 'Illawarra Hawks', 'Cairns Taipans'],
    Finland: ['Helsinki Seagulls'], Sweden: ['Sodertalje Kings'], Israel: ['Maccabi Tel Aviv', 'Hapoel Jerusalem'],
    Argentina: ['San Lorenzo'], Brazil: ['Flamengo', 'Franca'], Belgium: ['Filou Oostende'], Netherlands: ['ZZ Leiden'], England: ['London Lions'],
    Canada: ['Scarborough Shooting Stars', 'Montreal Alliance'],
    // Africa's prospects go to Europe, now and then to the BAL.
    Nigeria: ['ASVEL', 'Real Madrid', 'FC Barcelona', 'Gran Canaria', 'Paris Basketball', 'Cholet Basket', 'Joventut Badalona', 'Rivers Hoopers (BAL)'],
    Senegal: ['ASVEL', 'Cholet Basket', 'AS Monaco', 'Real Madrid', 'Paris Basketball', 'Gran Canaria', 'Bayern Munich', 'AS Douanes (BAL)'],
    Mali: ['ASVEL', 'Cholet Basket', 'Joventut Badalona', 'Real Madrid', 'Paris Basketball', 'Valencia Basket', 'Stade Malien (BAL)'],
    Cameroon: ['ASVEL', 'Real Madrid', 'Paris Basketball', 'Cholet Basket', 'Gran Canaria', 'Joventut Badalona', 'FAP (BAL)'],
    'South Sudan': ['Real Madrid', 'FC Barcelona', 'ASVEL', 'Paris Basketball', 'Joventut Badalona', 'Cobra Sport (BAL)'],
    'DR Congo': ['ASVEL', 'Real Madrid', 'Paris Basketball', 'Cholet Basket', 'Joventut Badalona', 'Petro de Luanda (BAL)'],
    'Dominican Republic': ['Leones de Santo Domingo'], 'Puerto Rico': ['Cangrejeros de Santurce', 'Leones de Ponce']
  };
  // Where a prospect plays before he's a pro: an academy or a club's youth
  // team (high school, in effect). Countries without one play for the club.
  const YOUTH = { France: 'INSEP', Spain: 'Real Madrid Youth', Serbia: 'Mega Basket Youth', Australia: 'NBA Global Academy', Germany: 'Bayern Munich Youth',
    Lithuania: 'Zalgiris Academy', Turkey: 'Fenerbahce Youth', Italy: 'Stella Azzurra', Greece: 'Panathinaikos Youth', Israel: 'Maccabi Youth',
    Nigeria: 'NBA Academy Africa', Senegal: 'SEED Academy', Mali: 'NBA Academy Africa', Cameroon: 'NBA Academy Africa',
    'South Sudan': 'NBA Academy Africa', 'DR Congo': 'NBA Academy Africa', Canada: 'Orangeville Prep' };
  const clubFor = (country, rng) => pick(CLUBS[country] || ['Real Madrid', 'ASVEL'], rng);
  function internationalWho(rng, taken) {
    for (let tries = 0; tries < 12; tries++) {
      const w = root.RosterGen && root.RosterGen.internationalIdentity ? root.RosterGen.internationalIdentity(rng) : null;
      if (w && !taken.has(w.name.toLowerCase())) { taken.add(w.name.toLowerCase()); return w; }
    }
    return null;
  }

  const POSITIONS = [['PG', 0.17], ['CG', 0.10], ['SG', 0.17], ['SF', 0.22], ['PF', 0.19], ['C', 0.15]];
  function pickPos(rng) {
    let x = rng();
    for (const [p, w] of POSITIONS) { x -= w; if (x <= 0) return p; }
    return 'SF';
  }

  // ---------- the AAU circuits ----------
  // Every prospect plays his spring and summer ball for a real program near
  // where he's from: mostly on the shoe-company circuits (Nike EYBL, Adidas
  // 3SSB, Under Armour), now and then Puma's PRO16, very rarely a program
  // outside them. The summer circuit (rp/js/summer-core.js) is played
  // between these programs.
  const CIRCUITS = [
    { key: 'EYBL', name: 'Nike EYBL', event: 'Peach Jam' },
    { key: '3SSB', name: 'Adidas 3SSB', event: '3SSB Championship' },
    { key: 'UAA', name: 'Under Armour Association', event: 'UAA Finals' },
    { key: 'PUMA', name: 'Puma PRO16', short: 'PRO16', event: 'PRO16 Finals' },
    { key: 'IND', name: 'Independent circuit', short: 'Independent', event: 'Independent Finals' }
  ];
  const REGIONS = {
    NE: 'ME NH VT MA RI CT NY NJ PA', MA: 'DE MD DC VA WV NC', SE: 'SC GA FL AL TN KY MS',
    MW: 'OH MI IN IL WI MN IA MO', SW: 'TX LA AR OK KS NE', W: 'CA NV AZ UT CO NM OR WA ID MT WY AK HI ND SD'
  };
  const regionOf = st => Object.keys(REGIONS).find(k => REGIONS[k].split(' ').includes(String(st || '').toUpperCase())) || 'SE';
  // "Program|home state" for each circuit.
  const PROGRAM_ROWS = {
    EYBL: 'AB Elite|TX,AZ Unity|AZ,Brad Beal Elite|MO,City Rocks|NY,Drive Nation|TX,Expressions Elite|MA,Florida Rebels|FL,Indy Heat|IN,Jet Academy|FL,JL3 Elite|TX,LivOn|LA,Meanstreets|IL,MoKan Elite|MO,Nightrydas Elite|FL,NY Lightning|NY,NY Rens|NY,Oakland Soldiers|CA,Paul George Elite|CA,Pro Skills|TX,PSA Cardinals|NY,Team CP3|NC,Team Durant|MD,Team Final|PA,Team Herro|WI,Team Melo|MD,Team Takeover|DC,Team Thad|TN,Team United|NC,UPLAY Canada|ON,Utah Prospects|UT,Vegas Elite|NV,Team WhyNot|CA',
    '3SSB': 'AE5|GA,Arkansas Hawks|AR,ASAK Elite|TX,Atlanta Celtics|GA,Austin Rivers SE Elite|FL,BABC|MA,Breakaway|IL,Brookwood Elite|ON,Cali Gold|CA,Compton Magic|CA,D1 Minnesota|MN,Game Elite|GA,Garner Road|NC,Indiana Elite|IN,Mass Rivals|MA,Midwest Basketball Club|OH,New Heights|NY,Open Gym Premier|CA,Slow Grind Elite|WA,Southern Assault|TX,Team Lillard|CA,Team Loaded|VA,Team Trae Young|OK,Tennessee Impact|TN,TJ Ford Elite|TX,Upward Stars|SC,Washington Warriors|WA,Wildcat Select|KY',
    UAA: '1 Nation|TX,AC Georgia|GA,Arizona Select|AZ,Atlanta Xpress|GA,B. Maze Elite|TN,C2K Elite|OH,Canada Elite|ON,Charlotte Aces|NC,DC Premier|DC,Fundamental U|IL,G3 Grind|IN,Grassroots Sizzle|MN,Illinois Wolves|IL,KC Run GMC|MO,Martin Brothers|IA,Middlesex Magic|MA,NJ Shoreshots|NJ,Philly Pride|PA,Riverside Hawks|NY,Seattle Select|WA,Team Thrill|MD,Team TMP|SC,Texas Hard Work|TX,Texas Impact|TX,Virginia Elite|VA,Wisconsin Playground Warriors|WI',
    PUMA: '3D Empire|TX,As Promised|MD,BTI United|CA,Colorado Collective|CO,CPSA|CA,Grand Park Premier|IN,High Major|AZ,Louisiana Elite|LA,LV Knicks|NV,PAC|KS,Team Miami|FL,Team New England|MA,Team Scoot|GA,WV Gold|WV',
    IND: 'BCRI|RI,Duval Elite|FL,Mac Irvin Fire|IL,Michigan Mystics|MI,NW Select|WA,Sanford Sports|SD'
  };
  const AAU_PROGRAMS = Object.entries(PROGRAM_ROWS).flatMap(([circuit, list]) => list.split(',').map(x => {
    const [name, state] = x.split('|');
    return { name, circuit, state, region: regionOf(state) };
  }));
  // The other ways a program gets written ("Team Takeover EYBL",
  // "Nightrydas", "WhyNot"). aauKey() makes two spellings one program.
  const AAU_ALIASES = {
    'expressions': 'expressions elite', 'nightrydas': 'nightrydas elite', 'mokan basketball': 'mokan elite', 'mokan': 'mokan elite',
    'cp3': 'team cp3', 'bradley beal elite': 'brad beal elite', 'ae5 basketball': 'ae5', 'arizona unity': 'az unity',
    'team why': 'team whynot', 'team why not': 'team whynot', 'why not': 'team whynot', 'whynot': 'team whynot', 'whynot favorites': 'team whynot',
    'team loaded va': 'team loaded', 'livon basketball': 'livon', 'new york lightning': 'ny lightning', 'new york renaissance': 'ny rens',
    'jl3': 'jl3 elite', 'martin bros': 'martin brothers', 'uplay': 'uplay canada', 'ar hawks': 'arkansas hawks', 'az select': 'arizona select',
    'insep academy': 'insep'
  };
  function aauKey(name) {
    const k = String(name || '').toLowerCase().replace(/\s+(eybl|3ssb|uaa|pro16)\s*$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
    return AAU_ALIASES[k] || k;
  }
  const PROGRAM_BY_KEY = new Map(AAU_PROGRAMS.map(p => [aauKey(p.name), p]));
  // The circuit a program plays on: written after its name, else known, else ''.
  function aauCircuit(name) {
    const m = /\s(EYBL|3SSB|UAA)\s*$/i.exec(String(name || ''));
    if (m) return m[1].toUpperCase();
    const own = PROGRAM_BY_KEY.get(aauKey(name));
    return own ? own.circuit : '';
  }

  // Roughly where each state is, for how far a program is from home.
  const GEO = {};
  ('AL,32.8,-86.8 AK,61.4,-150 AZ,33.7,-111.9 AR,34.9,-92.4 CA,36.1,-119.7 CO,39.5,-105 CT,41.6,-72.8 DE,39.3,-75.5 DC,38.9,-77 FL,28,-81.7 ' +
   'GA,33.5,-84.2 HI,21.1,-157.5 ID,43.9,-115.5 IL,41.3,-88.4 IN,39.8,-86.3 IA,42,-93.2 KS,38.5,-96.7 KY,37.9,-85 LA,30.7,-91.5 ME,44,-70 ' +
   'MD,39.1,-76.8 MA,42.3,-71.4 MI,42.7,-84 MN,45,-93.4 MS,32.5,-89.8 MO,38.7,-92 MT,46.6,-111 NE,41.2,-96.5 NV,36.8,-115.5 NH,43,-71.5 ' +
   'NJ,40.4,-74.5 NM,35,-106.4 NY,41,-74 NC,35.6,-79.5 ND,47,-99 OH,40.2,-82.8 OK,35.6,-97 OR,45.2,-122.7 PA,40.3,-76 RI,41.7,-71.5 ' +
   'SC,34,-81.2 SD,44,-97.5 TN,35.7,-87 TX,31.5,-96.8 UT,40.5,-111.9 VT,44.2,-72.7 VA,37.7,-77.6 WA,47.4,-122 WV,38.5,-81 WI,43.4,-88.5 ' +
   'WY,42.8,-106 ON,43.7,-79.4 QC,45.5,-73.6 BC,49.3,-123 AB,51,-114 MB,49.9,-97 NS,44.6,-63.6 SK,50.4,-104.6')
    .split(' ').forEach(x => { const [k, lat, lon] = x.split(','); GEO[k] = [Number(lat), Number(lon)]; });
  function miles(a, b) {
    const p = GEO[a], q = GEO[b];
    if (!p || !q) return 3000;
    const dy = (p[0] - q[0]) * 69, dx = (p[1] - q[1]) * 69 * Math.cos((p[0] + q[0]) * Math.PI / 360);
    return Math.hypot(dx, dy);
  }

  // How often each circuit takes a prospect, by where he's ranked: the
  // EYBL has the most of the best, 3SSB plenty of them too.
  const CIRCUIT_SHARE = [
    [25, { EYBL: 66, '3SSB': 25, UAA: 8, PUMA: 0.8, IND: 0.2 }],
    [100, { EYBL: 52, '3SSB': 30, UAA: 15, PUMA: 2.5, IND: 0.5 }],
    [Infinity, { EYBL: 36, '3SSB': 31, UAA: 25, PUMA: 6.5, IND: 1.5 }]
  ];
  const AAU_CAP = 6;          // one class's players on one program

  // His program: one near where he's from (a US state or a Canadian
  // province). a picks the circuit, b the program. counts: players each
  // program already has in the class, so rosters don't pile up.
  function aauProgramFor(from, rank, a, b, counts = {}) {
    const home = GEO[from] ? from : 'GA';
    const share = CIRCUIT_SHARE.find(([top]) => (Number(rank) || 999) <= top)[1];
    const open = AAU_PROGRAMS.map(p => ({ p, d: miles(home, p.state) })).filter(x => (counts[x.p.name] || 0) < AAU_CAP);
    const nearest = {};
    open.forEach(x => { nearest[x.p.circuit] = Math.min(nearest[x.p.circuit] == null ? Infinity : nearest[x.p.circuit], x.d); });
    const best = Math.min(...Object.values(nearest));
    // A circuit with nothing near him is much less likely.
    const odds = CIRCUITS.filter(c => nearest[c.key] != null).map(c => [c.key, share[c.key] * Math.exp(-(nearest[c.key] - best) / 160)]);
    let x = a * odds.reduce((n, [, w]) => n + w, 0), circuit = odds[0][0];
    for (const [k, w] of odds) { x -= w; circuit = k; if (x <= 0) break; }
    const pool = open.filter(o => o.p.circuit === circuit && o.d <= nearest[circuit] + 250)
      .map(o => ({ p: o.p, w: Math.exp(-(o.d - nearest[circuit]) / 90) / (1 + 0.5 * (counts[o.p.name] || 0)) }));
    let y = b * pool.reduce((n, o) => n + o.w, 0), pickd = pool[0].p;
    for (const o of pool) { y -= o.w; pickd = o.p; if (y <= 0) break; }
    counts[pickd.name] = (counts[pickd.name] || 0) + 1;
    return pickd.name;
  }
  // Where he's from, for AAU: his hometown's state or province, else the
  // state he's listed in (players from abroad play near their school).
  const PROVINCE_TAIL = /,\s*(ON|QC|BC|AB|MB|SK|NS)$/i;
  function aauHome(hometown, state) {
    const t = String(hometown || '').trim();
    const prov = PROVINCE_TAIL.exec(t);
    if (prov) return prov[1].toUpperCase();
    if (/,\s*(canada|can)$/i.test(t)) return 'ON';
    const st = stateIn(t);
    return US.has(st) ? st : String(state || '').trim().toUpperCase();
  }

  // ---------- scouting text ----------
  const STRENGTHS = {
    PG: ['Playmaking', 'Ball Handling', 'Court Vision', 'Pick-and-Roll', 'Pull-up Shooting', 'Speed', 'Shooter', 'IQ', 'On-ball Defense'],
    CG: ['Shot Creation', 'Bucket Getter', 'Ball Handling', 'Pull-up Shooting', 'Shooter', 'Playmaking', 'Athleticism', 'Physicals'],
    SG: ['Shooter', 'Shot Creation', 'Bucket Getter', 'Athleticism', 'Off-ball Movement', 'Lockdown Defender', 'Transition Scoring'],
    SF: ['Athleticism', 'Versatility', 'Lockdown Defender', 'Shooter', 'Slashing', 'Size', 'Bucket Getter', 'Physicals'],
    PF: ['Rebounder', 'Physicals', 'Face-up Scoring', 'Versatility', 'Rim Protector', 'Motor', 'Pick-and-Pop', 'Size'],
    C: ['Rim Protector', 'Rebounder', 'Size', 'Post Scoring', 'Physicals', 'Motor', 'Soft Touch', 'Screening']
  };
  const WEAKNESSES = {
    PG: ['Size', 'Defense', 'Streaky Shooter', 'Finishing Through Contact', 'Turnovers'],
    CG: ['Decision Making', 'Defense', 'Streaky Shooter', 'Shot Selection', 'Size'],
    SG: ['Playmaking', 'Defense', 'Streaky Shooter', 'Shot Selection', 'Strength'],
    SF: ['Ball Handling', 'Streaky Shooter', 'Consistency', 'Strength', 'Shot Creation'],
    PF: ['Poor Free Throw Shooter', 'Perimeter Defense', 'Ball Handling', 'Shooting Range', 'Lateral Quickness'],
    C: ['Poor Free Throw Shooter', 'Perimeter Defense', 'Mobility', 'Shooting Range', 'Ball Handling']
  };
  const OPENERS = {
    PG: ['Quick, heady point guard', 'Pass-first floor general', 'Crafty lead guard', 'Explosive point guard', 'Poised floor general'],
    CG: ['Dynamic combo guard', 'Scoring combo guard', 'Shifty combo guard', 'Strong-bodied combo guard'],
    SG: ['Smooth shooting guard', 'Athletic two-guard', 'Three-level scorer', 'Long, sweet-shooting guard'],
    SF: ['Long, versatile wing', 'Athletic slashing wing', 'Two-way wing', 'Big wing scorer'],
    PF: ['Physical stretch four', 'High-motor forward', 'Skilled face-up forward', 'Versatile combo forward'],
    C: ['Mobile rim protector', 'Big-bodied center', 'Long, athletic big', 'Skilled post center']
  };
  const MIDDLES = [
    'who plays with a real feel for the game', 'who impacts winning on both ends', 'with a frame that should fill out nicely',
    'who has shown steady improvement on the circuit', 'who competes on every possession', 'with a projectable skill set',
    'who can take over stretches of games', 'who thrives in transition'
  ];
  const CLOSERS = [
    'Needs to add consistency to become a high-major contributor.', 'Has the tools to outplay his ranking.',
    'Could become a multi-year starter.', 'The upside is obvious if the jumper keeps improving.',
    'Brings toughness and winning habits.', 'Still scratching the surface of his potential.'
  ];

  // ---------- what the scouting report says ----------
  // Each trait is +1 when the report lists it among the strengths, -1 among
  // the weaknesses (0 when it says nothing, or both).
  const TRAIT_WORDS = {
    shoot: [/shoot|shooter|marksman|sniper|\brange\b|3.?pt|three.?(point|ball)|from (three|deep)|jumper|jump shot|pick.?(and|n|&).?pop|spot.?up|catch.?and.?shoot|pull.?up|soft touch|stroke|spacing/i,
      /shoot|jumper|jump shot|\brange\b|3.?pt|three|from deep|outside shot|perimeter shot|spacing|streaky/i],
    play: [/playmak|passing|passer|vision|facilitat|distribut|floor general|assist|table.?setter|pick.?(and|n|&).?roll|point.?forward|creat\w* for/i,
      /playmak|passing|passer|vision|facilitat|distribut|assist|creat\w* for|court awareness/i],
    handle: [/ball.?handl|handle|ball security/i, /turnover|ball.?handl|handle|ball security|decision|careless|loose with/i],
    reb: [/rebound|glass|boards|motor/i, /rebound|glass|boards|box.?(ing)?.?out/i],
    rim: [/rim protect|shot.?block|blocking|interior def|paint protect|\banchor|rim deterr/i, /rim protect|shot.?block|interior def|paint protect/i],
    perim: [/on.?ball|lockdown|perimeter def|point.?of.?attack|steal|disrupt|\bpest\b|defender|defense|defensive|active hands/i,
      /(?<!interior )(defense|defensive)|defender|lateral|on.?ball|mobility|foot speed/i],
    score: [/scor|bucket|shot creat|self.?creat|isolation|three.?level|shot.?mak|offensive (game|skill|arsenal)/i,
      /scor|self.?creat|shot creat|creation|offensive (game|skill)|post (game|move)/i],
    finish: [/finish|slash|rim pressure|attack|driving|downhill|athletic|explos|vertical|bounce|\blob|rim.?run|dunk/i,
      /finish|contact|strength|frame|skinny|thin|explos|athletic/i],
    select: [/(?!)/, /shot selection|efficien|forces|ball.?stop|tunnel/i],
    motor: [/(?!)/, /condition|stamina|motor|effort|foul (trouble|prone)|fouling/i]
  };
  function traitsOf(report) {
    const t = { ft: 0 };
    Object.keys(TRAIT_WORDS).forEach(k => { t[k] = 0; });
    if (!report) return t;
    const read = (text, sign, seen) => String(text || '').split(/[,;\n\u2022|]+/).forEach(phrase => {
      const x = phrase.trim();
      if (!x) return;
      // Free throws are their own thing, not jump shooting.
      if (/free.?throw|\bft\b|foul shoot|at the line|charity/i.test(x)) { seen.ft = sign; return; }
      Object.entries(TRAIT_WORDS).forEach(([k, words]) => {
        if (!words[sign > 0 ? 0 : 1].test(x)) return;
        if (k === 'perim' && /rebound|rim|shot.?block|interior|paint/i.test(x)) return;
        if (k === 'score' && /rebound|pass|playmak/i.test(x)) return;
        seen[k] = sign;
      });
    });
    const up = {}, down = {};
    read(report.strengths, 1, up);
    read(report.weaknesses, -1, down);
    Object.keys(t).forEach(k => { t[k] = (up[k] || 0) + (down[k] || 0); });
    return t;
  }

  // The ranges a report puts on a line, as [stat, lowest, highest].
  // Counting stats are for a 32-minute game at 28 minutes; shooting and
  // rates are fractions.
  function reportBounds(pos, level, t, mpg) {
    const p = String(pos || 'SF').toUpperCase().split('/')[0];
    const g = ['PG', 'CG', 'SG', 'G'].includes(p) ? 0 : ['PF', 'C'].includes(p) || /^F\/C/i.test(String(pos)) ? 2 : 1;
    const by = (guard, wing, big) => [guard, wing, big][g];
    const lvl = level === 'hs' ? 1 : level === 'aau' ? 0.9 : 0.72;
    const k = lvl * clamp(mpg / 28, 0.45, 1.3);
    const out = [];
    const add = (stat, lo, hi) => out.push([stat, lo == null ? -Infinity : lo, hi == null ? Infinity : hi]);
    if (t.play > 0) add('apg', (p === 'PG' ? 4.8 : p === 'CG' ? 3.8 : by(2.8, 2.6, 1.8)) * k, null);
    if (t.play < 0) add('apg', null, (p === 'PG' ? 4.2 : p === 'CG' ? 3.2 : by(2.4, 2.0, 1.4)) * k);
    if (t.handle < 0) add('topg', by(2.5, 2.1, 1.9) * clamp(mpg / 28, 0.6, 1.2), null);
    if (t.reb > 0) add('rpg', (p === 'C' ? 8.8 : by(3.8, 5.8, 7.8)) * k, null);
    if (t.reb < 0) add('rpg', null, by(3.2, 4.6, 6.6) * k);
    if (t.rim > 0) add('bpg', by(0.5, 1.0, 1.9) * k, null);
    if (t.rim < 0) add('bpg', null, by(0.3, 0.5, 1.0) * k);
    if (t.perim > 0) add('spg', by(1.6, 1.4, 0.9) * k, null);
    if (t.perim < 0) add('spg', null, by(1.3, 1.0, 0.7) * k);
    if (t.shoot > 0) { add('fg3', 0.355, null); add('p3ar', by(0.34, 0.32, 0.18), null); add('ft', by(0.74, 0.72, 0.66), null); }
    if (t.shoot < 0) { add('fg3', null, 0.315); add('p3ar', null, by(0.45, 0.36, 0.2)); }
    if (t.ft > 0) add('ft', 0.8, null);
    if (t.ft < 0) add('ft', null, 0.65);
    if (t.finish > 0) { add('fg2', by(0.49, 0.52, 0.56), null); add('ftr', 0.3, null); }
    if (t.finish < 0) add('fg2', null, by(0.47, 0.5, 0.55));
    if (t.select < 0) { add('fg2', null, by(0.49, 0.52, 0.58)); add('fg3', null, 0.34); }
    return out;
  }
  // A value outside its range moves just inside it (not onto the edge, so
  // everybody with the same report doesn't get the same number).
  function within(v, lo, hi, u) {
    if (v < lo) return Math.min(hi, lo + u * Math.max(lo * 0.1, 0.012));
    if (v > hi) return Math.max(lo, hi - u * Math.max(hi * 0.1, 0.012));
    return v;
  }

  // ---------- statistics ----------
  // A season line built from position and talent: minutes, a box score,
  // shooting splits, and the advanced numbers the Statistics page shows.
  function statLine(rng, pos, rating, level, report) {
    const t = traitsOf(report);
    const gameMin = level === 'fiba' ? 40 : 32;
    const q = clamp((rating - 74) / 24, 0, 1);
    const big = pos === 'C' ? 1 : pos === 'PF' ? 0.7 : pos === 'SF' ? 0.35 : 0;
    const guard = pos === 'PG' ? 1 : pos === 'CG' ? 0.8 : pos === 'SG' ? 0.6 : 0;
    const lvl = level === 'hs' ? 1 : level === 'aau' ? 0.9 : 0.72;
    const n = () => gauss(rng) * 0.35;
    const gp = level === 'hs' ? Math.round(24 + rng() * 9) : level === 'aau' ? Math.round(14 + rng() * 12) : Math.round(5 + rng() * 3);
    // The scouting report pushes each number its way, then holds it there.
    const lean = (sign, up, down) => (sign > 0 ? up : sign < 0 ? down : 1);
    let mpg = clamp((level === 'fiba' ? 18 + q * 10 : 24 + q * 7) + n() * 4 - (t.motor < 0 ? 2.5 : 0), 12, gameMin - 2);
    let ppg = Math.max(3, ((9 + q * 16) * lvl * (mpg / 28) + n() * 3) * lean(t.score, 1.1, 0.83));
    let rpg = Math.max(1, ((3 + big * 5.5 + q * 2.5) * lvl * (mpg / 28) + n() * 1.2) * lean(t.reb, 1.22, 0.78));
    let apg = Math.max(0.3, ((1.1 + guard * 2.7 + q * 1.1) * lvl * (mpg / 28) + n() * 0.8) * lean(t.play, 1.35, 0.72));
    let spg = Math.max(0.2, ((0.7 + guard * 0.7 + q * 0.6) * (mpg / 28) + n() * 0.3) * lean(t.perim, 1.25, 0.75));
    let bpg = Math.max(0.1, ((0.2 + big * 1.8 + q * 0.6) * (mpg / 28) + n() * 0.3) * lean(t.rim, 1.45, 0.55));
    let topg = Math.max(0.5, (1.2 + apg * 0.28 + n() * 0.4) * lean(t.handle, 0.85, 1.3));
    let fg2 = clamp(0.47 + big * 0.1 + q * 0.06 + n() * 0.04 - (level === 'fiba' ? 0.03 : 0) + 0.028 * t.finish + 0.02 * t.select, 0.38, 0.72);
    let fg3 = clamp(0.32 + (1 - big) * 0.04 + q * 0.04 + n() * 0.04 + (t.shoot > 0 ? 0.03 : t.shoot < 0 ? -0.045 : 0) + 0.018 * t.select, 0.2, 0.46);
    let ft = clamp(0.7 + (1 - big) * 0.08 + q * 0.03 + n() * 0.05 - big * 0.06 + 0.025 * t.shoot + (t.ft > 0 ? 0.07 : t.ft < 0 ? -0.12 : 0), 0.45, 0.92);
    let p3ar = clamp((pos === 'C' ? 0.08 : pos === 'PF' ? 0.26 : pos === 'SF' ? 0.4 : 0.46) + n() * 0.08 + (big >= 0.7 ? 0.05 : 0.06) * t.shoot, 0.02, guard >= 0.8 ? 0.49 : 0.62);
    let ftr = clamp(0.32 + big * 0.12 + n() * 0.07 + 0.05 * t.finish, 0.15, 0.7);
    const held = { apg, topg, rpg, bpg, spg, fg2, fg3, ft, p3ar, ftr };
    const jitter = rngFor(`fit|${ppg}|${rpg}|${apg}|${fg3}`);
    reportBounds(pos, level, t, mpg).forEach(([k, lo, hi]) => { held[k] = within(held[k], lo, hi, jitter()); });
    ({ apg, topg, rpg, bpg, spg, fg2, fg3, ft, p3ar, ftr } = held);
    const perShot = (1 - p3ar) * fg2 * 2 + p3ar * fg3 * 3 + ftr * ft;
    const fga = ppg / perShot, fga3 = fga * p3ar, fga2 = fga - fga3, fta = fga * ftr;
    const fgm = fga2 * fg2 + fga3 * fg3;
    const fg = fgm / fga, efg = (fgm + 0.5 * fga3 * fg3) / fga, ts = ppg / (2 * (fga + 0.44 * fta));
    const P = 2.0 * gameMin, share = mpg / gameMin, rebCh = 0.46 * P * share;
    const orb = rpg * (0.18 + big * 0.14);
    const usg = clamp(100 * (fga + 0.44 * fta + topg) / (share * P * 1.12), 12, 38);
    const bpm = -1.5 + q * 9 + n() * 2;
    const rim = fga2 * clamp(0.5 + big * 0.3 + n() * 0.1, 0.3, 0.9);
    const mids = fga2 - rim;
    return {
      gp, mpg: r1(mpg), ppg: r1(ppg), rpg: r1(rpg), apg: r1(apg), spg: r1(spg), bpg: r1(bpg), topg: r1(topg),
      fg: pct(fg * 100), fg2: pct(fg2 * 100), fg3: pct(fg3 * 100), ft: pct(ft * 100),
      bpm: r1(bpm), obpm: r1(bpm * 0.6 + n()), dbpm: r1(bpm * 0.4 - n()),
      ts: pct(ts * 100), rts: pct((ts - 0.54) * 100), efg: pct(efg * 100),
      oreb: pct(100 * orb / rebCh), dreb: pct(100 * (rpg - orb) / rebCh), trb: pct(100 * rpg / (2 * rebCh)),
      ast: pct(100 * apg / Math.max(1, share * 0.42 * P - fgm)), tov: pct(100 * topg / (fga + 0.44 * fta + topg)),
      stl: pct(100 * spg / (share * P)), blk: pct(100 * bpg / (share * 0.54 * P)), usg: pct(usg),
      ftr: ftr.toFixed(3), p3ar: p3ar.toFixed(3),
      ortg: r1(100 + q * 18 + n() * 6 + 2.5 * t.select), drtg: r1(104 - q * 8 + n() * 5 - 2.5 * t.perim - 1.5 * t.rim),
      fga2: r1(fga2), rimFga: r1(rim), rimPct: pct(clamp(fg2 + 0.1, 0.45, 0.8) * 100),
      shortMidFga: r1(mids * 0.55), shortMidPct: pct(clamp(fg2 - 0.08, 0.3, 0.6) * 100),
      longMidFga: r1(mids * 0.45), longMidPct: pct(clamp(fg2 - 0.12, 0.25, 0.55) * 100),
      rimMidRatio: (rim / Math.max(0.1, mids)).toFixed(2), fga3: r1(fga3), fta: r1(fta)
    };
  }

  // A written line that says otherwise is brought into line with the
  // report: only the numbers that contradict it move, and the rates that
  // go with them move too. get/set read one player's row; prefix is the
  // level ('hs', 'aau', ...).
  function fitLine(get, set, prefix, pos, report, seed) {
    const t = traitsOf(report);
    const col = k => `${prefix}_${k}`;
    const text = k => String(get(col(k)) == null ? '' : get(col(k))).trim();
    const num = k => { const v = parseFloat(text(k)); return isNaN(v) ? null : v; };
    if (num('ppg') == null && num('gp') == null) return false;
    // Shooting reads as a fraction however it was written.
    const PCT = ['fg2', 'fg3', 'ft', 'p3ar', 'ftr'];
    const read = k => { const v = num(k); return v == null ? null : PCT.includes(k) && v > 1.5 ? v / 100 : v; };
    const write = (k, v) => {
      const s = text(k);
      if (!s) return;
      if (/%$/.test(s)) set(col(k), pct(PCT.includes(k) ? v * 100 : v));
      else if (PCT.includes(k)) set(col(k), parseFloat(s) > 1.5 ? String(r1(v * 100)) : v.toFixed(3));
      else set(col(k), String(r1(v)));
    };
    const scale = (keys, f) => keys.forEach(k => { const v = num(k); if (v != null) write(k, v * f); });
    const add = (keys, d) => keys.forEach(k => { const v = num(k); if (v != null) write(k, v + d); });
    const RATES = { apg: ['ast'], topg: ['tov'], rpg: ['oreb', 'dreb', 'trb'], bpg: ['blk'], spg: ['stl'] };
    const jitter = rngFor(`fit|${seed}|${prefix}`);
    const before = {};
    PCT.forEach(k => { before[k] = read(k); });
    let changed = false;
    // Written numbers get more room than generated ones: only a clear
    // contradiction (a "streaky shooter" making 37% of his threes) counts.
    reportBounds(pos, prefix === 'intl' ? 'fiba' : prefix, t, num('mpg') || 28).forEach(([k, tight, tightTop]) => {
      const rate = PCT.includes(k);
      const lo = rate ? tight - 0.025 : tight * 0.72;
      const hi = rate ? tightTop + (k === 'fg3' ? 0.03 : 0.045) : tightTop * 1.45;
      const old = read(k), u = jitter();
      if (old == null) return;
      const v = within(old, lo, hi, u);
      // Close enough is left as written.
      if (v === old || Math.abs(v - old) < (PCT.includes(k) ? 0.006 : 0.25)) return;
      write(k, v);
      changed = true;
      if (RATES[k] && old > 0) scale(RATES[k], v / old);
    });
    if (!changed) return false;
    // Efficiency follows the shooting that moved.
    const now = {};
    PCT.forEach(k => { now[k] = read(k); });
    if (PCT.every(k => now[k] != null)) {
      const efg = x => (1 - x.p3ar) * x.fg2 + 1.5 * x.p3ar * x.fg3;
      const fg = x => (1 - x.p3ar) * x.fg2 + x.p3ar * x.fg3;
      const ts = x => ((1 - x.p3ar) * x.fg2 * 2 + x.p3ar * x.fg3 * 3 + x.ftr * x.ft) / (2 * (1 + 0.44 * x.ftr));
      add(['efg'], 100 * (efg(now) - efg(before)));
      add(['fg'], 100 * (fg(now) - fg(before)));
      add(['ts', 'rts'], 100 * (ts(now) - ts(before)));
    }
    if (now.fg2 != null && before.fg2 != null && now.fg2 !== before.fg2) add(['rimPct', 'shortMidPct', 'longMidPct'], 100 * (now.fg2 - before.fg2));
    const a2 = num('fga2'), a3 = num('fga3');
    if (a2 != null && a3 != null && now.p3ar != null && now.p3ar !== before.p3ar) {
      const all = a2 + a3, three = all * now.p3ar;
      write('fga3', three); write('fga2', all - three);
      if (a2 > 0) scale(['rimFga', 'shortMidFga', 'longMidFga'], (all - three) / a2);
    }
    return true;
  }

  // ---------- schools ----------
  let SCHOOLS = null;
  function schools() {
    if (SCHOOLS) return SCHOOLS;
    const master = root.TeamsMaster || [];
    const P = root.Prestige;
    SCHOOLS = master.map(t => ({ name: t.name, prestige: P ? P.historyScore(t.name, t.conference) : 50 }));
    return SCHOOLS;
  }
  // Weighted pick of schools near the prestige a player of this rating
  // draws. Blue bloods pull the best; the rest spread down the ladder.
  // How many high-school signees a program takes in a class. Most rosters
  // now fill as much from the transfer portal as from high school.
  function quotaFor(prestige) {
    return prestige >= 90 ? 5 : prestige >= 74 ? 4 : prestige >= 55 ? 3 : 2;
  }
  function schoolWeights(rating, counts, spread) {
    // Top-100 prospects go almost entirely to high majors; the back of the
    // top 250 spreads into the mid-majors.
    const target = clamp(44 + (rating - 76) * 3.4, 30, 106);
    return schools().map(s => {
      const d = s.prestige - target;
      // Each school signs about as many as it has room for: a class of four
      // or five at the blue bloods, two or three further down. A school at
      // its number takes someone else only rarely.
      const have = counts[s.name] || 0;
      const full = have >= quotaFor(s.prestige) ? 0.02 : 1 / (1 + have * 0.35);
      return { s, w: Math.exp(-(d * d) / (2 * spread * spread)) * (0.6 + s.prestige / 100) * full };
    });
  }
  function drawSchool(rng, weights, taken) {
    const pool = weights.filter(x => !taken.has(x.s.name));
    let total = pool.reduce((n, x) => n + x.w, 0);
    let r = rng() * total;
    for (const x of pool) { r -= x.w; if (r <= 0) return x.s.name; }
    return pool.length ? pool[pool.length - 1].s.name : null;
  }

  // ---------- one generated prospect ----------
  // Identity, build and talent order depend only on the class year and
  // his place in the pool.
  function identity(key, year, taken, intl, gen = genOf(year)) {
    const rng = rngFor(`${gen}|recruit|${key}`);
    let who = intl ? internationalWho(rng, taken) : null;
    for (let tries = 0; !who && tries < 12; tries++) {
      const w = root.RosterGen && root.RosterGen.americanIdentity ? root.RosterGen.americanIdentity(null, rng) : { name: `Prospect ${key}`, hometown: 'Atlanta, GA' };
      // Domestic prospects only: the international pool is the sheet's.
      const st = (w.hometown.match(/,\s*([A-Z]{2})$/) || [])[1] || '';
      if (!US.has(st)) continue;
      if (!taken.has(w.name.toLowerCase())) { who = w; break; }
    }
    who = who || { name: `Prospect ${key}`, hometown: 'Atlanta, GA' };
    taken.add(who.name.toLowerCase());
    const country = intl ? countryOf(who.hometown) : '';
    const pos = pickPos(rng);
    const build = root.RosterGen ? root.RosterGen.generateBuild(pos, rng) : { ht: "6'5", wt: '195', heightInches: 77 };
    const wing = build.heightInches + Math.round(1 + rng() * 4 + (rng() < 0.15 ? 2 : 0));
    const born = new Date(Date.UTC(year - 19, 8, 1) + Math.floor(rng() * 364) * 86400000);
    const dobText = `${born.getUTCMonth() + 1}/${born.getUTCDate()}/${born.getUTCFullYear()}`;
    // A high-school senior is lighter than the college roster the position
    // ranges describe, and the youngest of the class haven't filled out yet:
    // they add the weight in college (see PlayerCore.enrollGain / growBody).
    // No random draws here, so the rest of the class is generated as before.
    let weight = build.wt;
    if (root.PlayerCore) {
      const w = parseInt(build.wt, 10);
      if (w > 0) weight = String(Math.max(150, w - 3 - root.PlayerCore.immatureBodyDeficit(dobText, who.name)));
    }
    const st = intl ? (COUNTRY[country] || 'INT') : (who.hometown.match(/,\s*([A-Z]{2})$/) || [])[1] || '';
    // A public or local high school; national academies are handed out by
    // rank (schoolFor) once his place in the class is known.
    let hs = 'Central High';
    for (let i = 0; i < 6; i++) { hs = root.RosterGen ? root.RosterGen.generateHighSchool(rng) : 'Central High'; if (!NAMED_ACADEMIES.includes(hs)) break; }
    return {
      rng, name: who.name, hometown: who.hometown, state: st, pos, hs, country,
      height: `${Math.floor(build.heightInches / 12)}'${build.heightInches % 12}"`, weight,
      wingspan: `${Math.floor(wing / 12)}'${wing % 12}"`,
      dob: dobText,
      jitter: gauss(rng) * 0.35
    };
  }

  function profileText(rng, pos) {
    const s = STRENGTHS[pos] || STRENGTHS.SF, w = WEAKNESSES[pos] || WEAKNESSES.SF;
    const strengths = [], weaknesses = [];
    while (strengths.length < 3) { const x = pick(s, rng); if (!strengths.includes(x)) strengths.push(x); }
    // A weakness never contradicts a strength ("Shooter" and "Streaky
    // Shooter", "Lockdown Defender" and "Defense").
    const clash = (a, b) => { const k = t => t.toLowerCase().replace(/streaky |poor |perimeter |on-ball |lockdown /g, '').replace(/defender/, 'defense').replace(/free throw shooter/, 'shooter').replace(/physicals/, 'strength').replace(/^size$/, 'size'); return k(a).includes(k(b)) || k(b).includes(k(a)); };
    let guard = 0;
    while (weaknesses.length < 2 && guard++ < 40) { const x = pick(w, rng); if (!weaknesses.includes(x) && !strengths.some(y => clash(x, y))) weaknesses.push(x); }
    const scouting = `${pick(OPENERS[pos] || OPENERS.SF, rng)} ${pick(MIDDLES, rng)}. ${pick(CLOSERS, rng)}`;
    return { strengths: strengths.join(', '), weaknesses: weaknesses.join(', '), scouting };
  }

  // A sheet player with no report at all (no scouting, strengths or
  // weaknesses) is given one, the same kind generated players get. It comes
  // from his name and class, so it reads the same on every page and visit.
  // One written word of any of the three and his report is left alone.
  function fillReport(r, year, K) {
    const text = k => String(r[K(k)] || '').trim();
    const blank = k => !text(k) || /^n\/a$/i.test(text(k));
    if (!text('name') || !['scouting', 'strengths', 'weaknesses'].every(blank)) return;
    const made = profileText(rngFor(`report|${year}|${text('name').toLowerCase()}`), (text('pos') || 'SF').toUpperCase().split('/')[0]);
    ['scouting', 'strengths', 'weaknesses'].forEach(k => { r[K(k)] = made[k]; });
    r.__madeUpReport = true;
  }

  // ---------- a class ----------
  // sheetRows: the sheet's domestic rows for this class (row objects in
  // the caller's key style). Returns the generated rows, and writes each
  // sheet row's place in the combined ranking into its rank column.
  function buildClass(year, sheetRows, K, allNames) {
    const get = (r, k) => r[K(k)];
    const set = (r, k, v) => { r[K(k)] = v; };
    const num = v => { const n = parseFloat(String(v == null ? '' : v).replace('%', '')); return isNaN(n) ? null : n; };
    // Some classes are stronger than others. When the sheet has a #1, the
    // class is built down from him; otherwise its #1 is drawn (classTop).
    const sheetOne = sheetRows.find(r => num(get(r, 'rank')) === 1 && num(get(r, 'rating')) != null);
    const T = curveFor(sheetOne ? num(get(sheetOne, 'rating')) : classTop(year));

    // Sheet players first, in the sheet's own order, each placed where his
    // rating belongs (never ahead of a player the sheet ranks above him).
    // Rated under 70: unranked, and no stars.
    sheetRows.forEach(r => {
      const rt = num(get(r, 'rating'));
      if (rt != null) set(r, 'stars', starsFor(rt) ? String(starsFor(rt)) : '');
      if (rt != null && rt < 70) { set(r, 'sheetRank', get(r, 'rank')); set(r, 'rank', ''); r.__unranked = true; }
    });
    const ordered = sheetRows.filter(r => !r.__unranked).sort((a, b) => (num(get(a, 'rank')) || 9e4) - (num(get(b, 'rank')) || 9e4) || (num(get(b, 'rating')) || 0) - (num(get(a, 'rating')) || 0));
    const taken = new Set();
    let prev = 0;
    ordered.forEach(r => {
      const rating = num(get(r, 'rating'));
      let slot;
      if (rating != null) {
        slot = prev + 1;
        while (slot < SLOTS && T(slot) > rating + 0.5) slot++;
        // Generated players can pass sheet players, but only so far: the
        // sheet's #1 stays in the top two, its #20 in the top 27.
        const authored = num(get(r, 'rank'));
        if (authored) slot = Math.max(prev + 1, Math.min(slot, Math.ceil(authored * 1.3) + 1));
        // The sheet's #1 is the class's #1.
        if (authored === 1) slot = 1;
      } else {
        slot = Math.max(prev + 1, num(get(r, 'rank')) || prev + 1);
      }
      taken.add(slot);
      prev = slot;
      set(r, 'sheetRank', get(r, 'rank'));
      set(r, 'rank', String(slot));
      r.__slot = slot;
    });

    // Generated prospects fill the open places, best first.
    const NO = /^(uncommitted|uncommited|undecided|open|tbd|n\/a|none|-)$/i;
    const commitOf = r => { const c = String(get(r, 'committedSchool') || '').trim(); return c && !NO.test(c) ? c : ''; };
    const committedShare = sheetRows.length >= 10 ? sheetRows.filter(commitOf).length / sheetRows.length : 0;
    const commits = committedShare >= 0.5;
    const aauCounts = {};
    const counts = {};
    sheetRows.forEach(r => { const c = commitOf(r); if (c) counts[c] = (counts[c] || 0) + 1; });
    const out = [];
    const sheetAt = {};
    ordered.forEach(r => { sheetAt[r.__slot] = num(get(r, 'rating')); });
    let j = 0, above = null;
    // Prep places: the open slots this class will fill, and how full each
    // prep already is with the sheet's players.
    const openSlots = [];
    for (let slot = 1; slot <= SLOTS && openSlots.length < POOL; slot++) if (!taken.has(slot)) openSlots.push(slot);
    // About one generated prospect in fifty is from abroad and finishing
    // high school in the States, which means at a prep.
    const intlAt = j => rngFor(`${genOf(year)}|intl|${year}|${j}`)() < 0.02;
    const intlSlots = openSlots.filter((slot, i) => intlAt(i));
    const schoolCounts = new Map(), sheetAtPrep = [];
    // Ranked sheet players with no school yet are given one here too.
    const noSchool = ordered.filter(r => {
      const st = String(get(r, 'state') || '').trim().toUpperCase();
      return !String(get(r, 'hs') || '').trim() && String(get(r, 'name') || '').trim() && (!st || US.has(st));
    });
    ordered.forEach(r => {
      const s = findSchool(get(r, 'hs'), get(r, 'state'), get(r, 'hometown'));
      if (!s || !s.circuit) return;
      sheetAtPrep.push(r.__slot);
      if (r.__slot <= 100) schoolCounts.set(s.name, (schoolCounts.get(s.name) || 0) + 1);
    });
    const atPrep = prepPlaces(year, openSlots.filter(s => !intlSlots.includes(s)).concat(noSchool.map(r => r.__slot)), sheetAtPrep.concat(intlSlots));
    intlSlots.forEach(s => atPrep.add(s));
    noSchool.forEach(r => {
      const name = String(get(r, 'name')).trim();
      const rng = rngFor(`${genOf(year)}|sheetschool|${year}|${name.toLowerCase()}`);
      const current = String(get(r, 'hometown') || '').trim();
      if (atPrep.has(r.__slot)) {
        const prep = prepFor(rng, schoolCounts, r.__slot <= 100);
        if (r.__slot <= 100) schoolCounts.set(prep.name, (schoolCounts.get(prep.name) || 0) + 1);
        set(r, 'hs', prep.name);
      } else if (root.RosterGen) {
        set(r, 'hs', localSchoolName(root.RosterGen.generateHighSchool(rng)));
        r.__madeUpSchool = true;
        const who = current ? null : root.RosterGen.americanIdentity(null, rng);
        if (who && US.has(stateIn(who.hometown))) { set(r, 'hometown', who.hometown); set(r, 'state', stateIn(who.hometown)); }
      }
    });
    // The sheet's players: blanks filled, hometown and state to match the
    // school, an AAU program near home, stats that match the report.
    sheetRows.slice().sort((a, b) => (a.__slot || 999) - (b.__slot || 999)).forEach(r => {
      fillBlanks(r, year, K);
      if (!r.__madeUpSchool) settleHometown(r, K);
      settleAau(r, K, aauCounts);
      fillReport(r, year, K);
      settleStats(r, K, ['hs', 'aau', 'fiba']);
    });
    for (let slot = 1; slot <= SLOTS && j < POOL; slot++) {
      if (taken.has(slot)) { if (sheetAt[slot] != null) above = sheetAt[slot]; continue; }
      // About one in forty is from overseas, playing his high-school ball
      // in the States: ranked with everyone else.
      const intl = intlAt(j);
      const id = identity(`${year}|${j}`, year, allNames, intl);
      const rng = id.rng;
      // (These two draws keep the rest of his profile as it was.)
      if (rng() < (slot <= 5 ? 0.95 : slot <= 25 ? 0.85 : slot <= 100 ? 0.68 : slot <= 175 ? 0.42 : 0.28)) rng();
      let prep = null;
      if (atPrep.has(slot)) {
        prep = prepFor(rngFor(`${genOf(year)}|school|${year}|${j}`), schoolCounts, slot, Number(year));
        if (slot <= 100) schoolCounts.set(prep.name, (schoolCounts.get(prep.name) || 0) + 1);
        id.hs = prep.name;
      } else id.hs = localSchoolName(id.hs);
      // The state is the school's (the sheet's convention, and what ranks
      // him by state). An international is from abroad but listed there.
      if (prep) {
        if (!id.country) id.hometown = prepHometown(prep, rngFor(`${genOf(year)}|home|${year}|${j}`));
        id.state = stateIn(prep.towns[0]);
      }
      // Never rated above a sheet player ranked ahead of him.
      let rating = Math.round(clamp(T(slot) + id.jitter, 60, GEN_MAX));
      // At the very top of the curve, where he'd be past the generated
      // ceiling, he lands somewhere in the low-to-mid 90s instead of all
      // of them piling up at the ceiling.
      if (T(slot) + id.jitter > GEN_MAX + 0.5) rating = GEN_MAX - Math.floor(rngFor(`${genOf(year)}|top|${year}|${j}`)() * 3);
      if (above != null) rating = Math.min(rating, Math.round(above));
      const text = profileText(rng, id.pos);
      // Recruitment: offers from schools around his level, a final list,
      // and where he ends up if this class has committed.
      const wts = schoolWeights(rating, counts, rating >= 84 ? 8 : 11);
      const nOffers = Math.round(clamp(4 + (rating - 76) * 0.45 + rng() * 4, 3, 16));
      const offers = new Set();
      while (offers.size < nOffers) { const s = drawSchool(rng, wts, offers); if (!s) break; offers.add(s); }
      let school = '';
      const offerList = [...offers];
      if (commits && offerList.length) {
        const w2 = wts.filter(x => offers.has(x.s.name));
        school = drawSchool(rng, w2, new Set()) || offerList[0];
        counts[school] = (counts[school] || 0) + 1;
      }
      const finalN = Math.min(offerList.length, rating >= 88 ? 3 + Math.floor(rng() * 3) : 2 + Math.floor(rng() * 3));
      const finalList = offerList.slice(0, finalN);
      if (school && !finalList.includes(school)) finalList[finalList.length - 1] = school;
      const row = {};
      const put = (k, v) => set(row, k, v);
      put('rank', String(slot)); put('classYear', String(year)); put('name', id.name); put('dob', id.dob);
      put('hs', id.hs); put('pos', id.pos); put('height', id.height); put('weight', id.weight); put('wingspan', id.wingspan);
      put('hometown', id.hometown); put('state', id.state); put('stars', String(starsFor(rating))); put('rating', String(rating));
      if (id.country) put('country', id.country);
      put('committedSchool', school);
      put('commitLogo', ''); put('avatar', '');
      put('offers', offerList.join(', '));
      put('finalListTitle', school ? `Final ${finalList.length}` : `Top ${finalList.length}`);
      put('finalList', finalList.join(', '));
      put('accolades', '');
      put('scouting', text.scouting); put('strengths', text.strengths); put('weaknesses', text.weaknesses);
      const aauA = rng(), aauB = rng();
      const levels = [['hs', id.hs], ['aau', aauProgramFor(aauHome(id.hometown, id.state), slot, aauA, aauB, aauCounts)]];
      if (id.country) levels.push(['fiba', `${id.country} ${rng() < 0.5 ? 'U17' : 'U18'}`]);
      else if (rating >= 91 && rng() < 0.6) levels.push(['fiba', rng() < 0.5 ? 'USA U17' : 'USA U18']);
      levels.forEach(([lvl, team]) => {
        const line = statLine(rng, id.pos, rating, lvl, text);
        put(`${lvl}_team`, team);
        Object.entries(line).forEach(([k, v]) => put(`${lvl}_${k}`, String(v)));
      });
      put('generated', 'TRUE');
      row.__tab = String(year);
      row.__slot = slot;
      row.__generated = true;
      out.push(row);
      j++;
    }

    // The ranking follows the ratings. Generated players were drawn for
    // open places on the curve, but nobody is ranked ahead of a sheet
    // player rated higher than him: the sheet's players keep their own
    // order, a generated player goes ahead of one only when he's rated
    // higher (never ahead of the sheet's #1, and the sheet's #20 still
    // stays in the top 27), and ties go to the sheet.
    const ratingOf = r => { const v = num(get(r, 'rating')); return v != null ? v : T(r.__slot); };
    const gens = out.slice().sort((a, b) => ratingOf(b) - ratingOf(a) || a.__slot - b.__slot);
    const final = [];
    let si = 0, gi = 0;
    while (si < ordered.length || gi < gens.length) {
      const sp = ordered[si], gp = gens[gi];
      let takeGen = !!gp;
      if (gp && sp) {
        const authored = num(get(sp, 'sheetRank'));
        const latest = authored ? Math.ceil(authored * 1.3) + 1 : Infinity;
        takeGen = authored !== 1 && ratingOf(gp) > ratingOf(sp) && final.length + 1 < latest;
      }
      if (takeGen) { final.push(gp); gi++; } else { final.push(sp); si++; }
    }
    final.forEach((r, i) => { set(r, 'rank', String(i + 1)); r.__slot = i + 1; });
    return out.concat(overseas(year, K, allNames, T, commits, counts));
  }

  // Overseas prospects on the radar: playing for a club or academy abroad,
  // unranked in the national list. Some commit to a college; the rest stay
  // pro, and are in the draft pool when they're old enough.
  function overseas(year, K, allNames, T, commits, counts) {
    const set = (r, k, v) => { r[K(k)] = v; };
    const cr = rngFor(`${genOf(year)}|overseas|${year}`);
    const n = 8 + Math.floor(cr() * 6);
    const out = [];
    for (let k = 0; k < n; k++) {
      const id = identity(`${year}|intl|${k}`, year, allNames, true);
      const rng = id.rng;
      const eq = 1 + Math.floor(250 * Math.pow(rng(), 0.7));        // the rank his talent would earn
      const rating = Math.round(clamp(T(eq) + id.jitter, 72, GEN_MAX));
      const club = clubFor(id.country, rng);
      const text = profileText(rng, id.pos);
      let school = '', offers = [];
      if (rng() < 0.45) {
        const wts = schoolWeights(rating, counts, 10);
        const n2 = Math.round(clamp(2 + (rating - 76) * 0.25 + rng() * 3, 2, 9));
        const o = new Set();
        while (o.size < n2) { const s = drawSchool(rng, wts, o); if (!s) break; o.add(s); }
        offers = [...o];
        if (commits && offers.length && rng() < 0.75) { school = offers[0]; counts[school] = (counts[school] || 0) + 1; }
      }
      const row = {};
      const put = (kk, v) => set(row, kk, v);
      put('rank', ''); put('classYear', String(year)); put('name', id.name); put('dob', id.dob);
      put('hs', YOUTH[id.country] || club); put('pos', id.pos); put('height', id.height); put('weight', id.weight); put('wingspan', id.wingspan);
      put('hometown', id.hometown); put('state', 'INT'); put('country', id.country);
      put('stars', String(starsFor(rating))); put('rating', String(rating));
      put('committedSchool', school);
      // A club only when he's signed pro; otherwise it's where he last played.
      put('proClub', !school && commits ? club : '');
      if (!school && !commits) put('intlTeam', club);
      put('commitLogo', ''); put('avatar', ''); put('offers', offers.join(', '));
      put('finalListTitle', offers.length ? `Top ${Math.min(3, offers.length)}` : ''); put('finalList', offers.slice(0, 3).join(', '));
      put('accolades', '');
      put('scouting', text.scouting); put('strengths', text.strengths); put('weaknesses', text.weaknesses);
      [['intl', YOUTH[id.country] || club], ['fiba', `${id.country} ${rng() < 0.5 ? 'U17' : 'U18'}`]].forEach(([lvl, team]) => {
        const line = statLine(rng, id.pos, rating - 3, 'fiba', text);
        put(`${lvl}_team`, team);
        Object.entries(line).forEach(([kk, v]) => put(`${lvl}_${kk}`, String(v)));
      });
      put('generated', 'TRUE');
      row.__tab = String(year);
      row.__generated = true;
      row.__overseas = true;
      out.push(row);
    }
    return out;
  }

  // Fills a sheet row that only has a name (a placeholder the sheet hasn't
  // got to yet) with a generated build and bio, keyed by his name. Any
  // column the sheet fills in wins.
  function fillBlanks(r, year, K) {
    const get = k => r[K(k)];
    const set = (k, v) => { if (!String(get(k) || '').trim()) r[K(k)] = v; };
    const blank = k => !String(get(k) || '').trim() || /^n\/a$/i.test(String(get(k)).trim());
    // A player with his basics filled in only gets any missing measurements.
    if (!blank('pos') && !blank('rating')) {
      if (!['height', 'weight', 'wingspan'].some(blank)) return;
      const id = identity(`fill|${year}|${String(get('name')).toLowerCase()}`, year, new Set(), false, GEN);
      const put = (k, v) => { if (blank(k)) r[K(k)] = v; };
      put('height', id.height); put('weight', id.weight); put('wingspan', id.wingspan);
      return;
    }
    const id = identity(`fill|${year}|${String(get('name')).toLowerCase()}`, year, new Set(), false, GEN);
    const rating = Math.round(clamp(curve(r.__slot || 100), 60, GEN_MAX));
    set('pos', id.pos); set('height', id.height); set('weight', id.weight); set('wingspan', id.wingspan);
    set('hometown', id.hometown); set('state', id.state); set('hs', id.hs); set('dob', id.dob);
    set('rating', String(rating)); set('stars', String(starsFor(rating)));
    r.__filled = true;
  }

  // A sheet player's state is his school's, and his hometown fits it: at a
  // local school, the school's area; at a prep, the same part of the country
  // (a few come from further off). A player from abroad keeps his hometown.
  function settleHometown(r, K) {
    const hs = r[K('hs')], current = String(r[K('hometown')] || '').trim();
    const school = listedSchool(hs, r[K('state')], current);
    if (!school) return;
    const st = stateIn(school.towns[0]);
    if (!US.has(st)) return;
    const name = String(r[K('name')] || '').toLowerCase();
    if (!fromAbroad(current)) {
      if (!school.circuit) {
        const home = hometownFor(hs, current, name, r[K('state')]);
        if (home) r[K('hometown')] = home;
      } else {
        const rng = rngFor(`home|${name}|${school.name}`);
        const home = stateIn(current);
        const travels = rng() < 0.15;
        const near = school.towns.find(t => t.split(',')[0].toLowerCase() === current.split(',')[0].toLowerCase());
        if (US.has(home) && (regionOf(home) === regionOf(st) || travels)) r[K('hometown')] = current.replace(/,\s*[a-z]{2}$/i, `, ${home}`);
        else if (near && (!home || !US.has(home))) r[K('hometown')] = near;
        else r[K('hometown')] = prepHometown(school, rng);
      }
    }
    r[K('state')] = st;
  }

  // His AAU program: the sheet's, when it's a shoe-circuit program near
  // where he's from; otherwise one that is. "DNP" stays a summer off.
  function settleAau(r, K, counts) {
    const name = String(r[K('name')] || '').trim();
    const listed = String(r[K('aau_team')] || '').trim();
    if (!name || /^dnp$/i.test(listed)) return;
    const from = aauHome(r[K('hometown')], r[K('state')]);
    if (!GEO[from]) return;
    const own = PROGRAM_BY_KEY.get(aauKey(listed));
    if (own && own.circuit !== 'IND' && miles(from, own.state) <= 350 && (counts[own.name] || 0) < AAU_CAP + 2) {
      counts[own.name] = (counts[own.name] || 0) + 1;
      r[K('aau_team')] = own.name;
      return;
    }
    const rng = rngFor(`aau|${name.toLowerCase()}|${r[K('classYear')] || r.__tab}`);
    r[K('aau_team')] = aauProgramFor(from, r.__slot, rng(), rng(), counts);
  }

  // His stat lines: the written ones kept where they agree with the scouting
  // report; a level with no line at all gets one built from the report.
  function settleStats(r, K, levels) {
    const report = { strengths: r[K('strengths')], weaknesses: r[K('weaknesses')] };
    if (!String(report.strengths || '').trim() && !String(report.weaknesses || '').trim()) return;
    const name = String(r[K('name')] || '').toLowerCase();
    const get = k => r[K(k)];
    const set = (k, v) => { r[K(k)] = v; };
    const pos = String(r[K('pos')] || 'SF').toUpperCase();
    const rating = parseFloat(r[K('rating')]);
    levels.forEach(lvl => {
      // Stats you wrote are never bent to fit a made-up report.
      if (r.__madeUpReport && String(get(`${lvl}_ppg`) || '').trim()) return;
      if (fitLine(get, set, lvl, pos, report, name)) return;
      const blank = !String(get(`${lvl}_ppg`) || '').trim() && !String(get(`${lvl}_gp`) || '').trim();
      // High school and AAU are lines every prospect has.
      if (!blank || (lvl !== 'hs' && lvl !== 'aau') || isNaN(rating)) return;
      if (lvl === 'aau' && !String(get('aau_team') || '').trim()) return;
      if (lvl === 'aau' && /^dnp$/i.test(String(get('aau_team')).trim())) return;
      const line = statLine(rngFor(`line|${name}|${lvl}`), pos.split('/')[0], rating, lvl, report);
      Object.entries(line).forEach(([k, v]) => set(`${lvl}_${k}`, String(v)));
      if (lvl === 'hs' && !String(get('hs_team') || '').trim()) set('hs_team', String(get('hs') || ''));
    });
  }

  // rows: every row the sheet loader read. opts.keys: 'lower' when the
  // caller's parser lower-cases and strips column names (the NCAA RP).
  // opts.classes: class years that have a tab. Returns rows + generated.
  function augment(rows, opts = {}) {
    const lower = opts.keys === 'lower';
    const K = k => (lower ? k.toLowerCase().replace(/[^a-z0-9]/g, '') : k);
    const allNames = new Set(rows.map(r => String(r[K('name')] || '').trim().toLowerCase()).filter(Boolean));
    const byClass = {}, abroad = [];
    rows.forEach(r => {
      if (!/^\d{4}$/.test(String(r.__tab || ''))) return;
      // Overseas players (listed as INT, or not ranked by the sheet) are
      // their own pool; an international ranked in the class is ranked here.
      const st = String(r[K('state')] || '').trim().toUpperCase();
      const ranked = /^\d+$/.test(String(r[K('rank')] || '').trim());
      // At a US high school he's ranked here, wherever he's from.
      if (st && !US.has(st) && !ranked && !schoolState(r[K('hs')], '', r[K('hometown')])) { abroad.push(r); return; }
      // The class column decides the class; the tab is the fallback.
      const cy = String(r[K('classYear')] || '').trim();
      const y = /^\d{4}$/.test(cy) ? cy : r.__tab;
      (byClass[y] = byClass[y] || []).push(r);
    });
    const years = [...new Set([...(opts.classes || []), ...Object.keys(byClass)].filter(y => /^\d{4}$/.test(String(y))))].sort();
    let out = rows.slice();
    years.forEach(y => {
      const sheet = byClass[y] || [];
      const gen = buildClass(Number(y), sheet, K, allNames);
      out = out.concat(gen);
    });
    // The sheet's overseas players: stars from their rating, and any
    // missing measurements filled in.
    abroad.forEach(r => {
      const y = Number(String(r[K('classYear')] || r.__tab).trim()) || Number(r.__tab);
      fillBlanks(r, y, K);
      fillReport(r, y, K);
      const rt = parseFloat(r[K('rating')]);
      if (!isNaN(rt)) r[K('stars')] = starsFor(rt) ? String(starsFor(rt)) : '';
      settleStats(r, K, ['intl', 'fiba']);
    });
    return out;
  }

  const api = { prepSchools, prepSchool, localSchool, powersOf, SLOTS, POOL, GEN_MAX, CIRCUITS, AAU_PROGRAMS, aauKey, aauCircuit, REGIONS, regionOf, aauProgramFor, setResets, getResets, genOf, quotaFor, curve, curveFor, classTop, starsFor, projectionFor, statLine, buildClass, augment, hash, rngFor, ACADEMIES, PREPS, isPrep, findSchool, hometownFor, schoolState, aauHome, miles, traitsOf, reportBounds, fitLine };
  root.RecruitGen = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
