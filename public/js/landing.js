/* Marketing page (index.html): the product walkthrough, call-to-action
   tracking and the contact panel.
   Kept in its own file, not inline in the page, so the Content Security
   Policy in vercel.json can forbid inline scripts. */
(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function el(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }


  /* ---------- What's inside: six jobs, five modules, one stewardship score ---------- */
  var DIMS = ['Timeliness', 'Compliance', 'Oversight', 'Reach', 'Impact'];
  var WEIGHTS = [35, 35, 10, 10, 10];
  var BUILDING = [78, 74, 72, 68, 70];
  var BASE = [60, 52, 60, 70, 70];
  var JOBS = [
    { title: 'Knows what is due', sub: 'Every obligation, filing and step, as a card in your feed', area: 'Home', dims: [60, 76, 60, 70, 70] },
    { title: 'Runs the meeting', sub: 'Notice in the legal window, quorum, minutes approved by vote', area: 'Community', dims: [68, 76, 60, 90, 70] },
    { title: 'Handles the problem', sub: '32 runbooks: the leak, the late owner, the records request', area: 'Board Room', dims: [76, 76, 90, 90, 70] },
    { title: 'Keeps the books', sub: 'A month close that runs itself, statements owners can read', area: 'Funds', dims: [76, 88, 90, 90, 70] },
    { title: 'Plans for the future', sub: 'Replacement years, a reserve lever, a budget adopted on time', area: 'Funds', dims: [84, 88, 90, 90, 100], note: 'No special assessment in 2031.' },
    { title: 'Proves it', sub: '45 obligations with receipts, seven years of records', area: 'Building', dims: [84, 100, 90, 90, 100], note: 'Owners see the same number.' }
  ];
  function total(d) { var t = 0; for (var i = 0; i < 5; i++) t += d[i] * WEIGHTS[i] / 100; return Math.round(t); }
  JOBS.forEach(function (j, i) {
    var prev = i ? JOBS[i - 1].dims : BASE;
    j.moved = DIMS.filter(function (_, k) { return j.dims[k] !== prev[k]; });
    j.prev = total(prev); j.score = total(j.dims);
    j.effect = j.moved.join(' and ') + (j.moved.length > 1 ? ' move. ' : ' moves. ') + j.prev + ' to ' + j.score + '.' + (j.note ? ' ' + j.note : '');
  });

  var CHECK = '<svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
  function chip(tone, text) { return '<span class="chip ' + tone + '">' + esc(text) + '</span>'; }
  function ptabs(tabs, on, cls) {
    return '<span class="ptabs' + (cls ? ' ' + cls : '') + '">' + tabs.map(function (t) {
      var name = typeof t === 'string' ? t : t[0], badge = typeof t === 'string' ? '' : t[1], tone = typeof t === 'string' ? 'ghost' : (t[2] || 'ghost');
      return '<span class="' + (name === on ? 'on' : '') + '">' + esc(name) + (badge ? chip(name === on ? 'cyan' : tone, badge) : '') + '</span>';
    }).join('') + '</span>';
  }
  function header(title, status, tabs, on, extra) { return '<div class="mhd"><div class="t"><h5>' + esc(title) + '<i>i</i></h5><span class="st">' + status + '</span></div><div class="tr">' + ptabs(tabs, on) + (extra || '') + '</div></div>'; }
  function tile(tone, label, value, unit, sub, actLabel, actBtn) { return '<div class="tile ' + tone + '"><span class="l">' + esc(label) + '</span><span class="v">' + esc(value) + (unit ? '<small' + (unit.length > 2 ? ' class="long"' : '') + '>' + esc(unit) + '</small>' : '') + '</span><span class="m">' + esc(sub) + '</span><span class="a"><span>' + esc(actLabel) + '</span><b>' + esc(actBtn) + '</b></span></div>'; }
  function frow(lead, title, why, right) { return '<div class="frow">' + lead + '<span class="tx"><b>' + esc(title) + '</b><span>' + esc(why) + '</span></span>' + (right || '') + '</div>'; }
  function step(state, title, why, right) { return frow('<span class="st ' + state + '">' + (state === 'done' ? CHECK : '') + '</span>', title, why, right); }
  function table(cols, rows) {
    return '<table class="tb"><thead><tr>' + cols.map(function (c) { return '<th style="width:' + c[1] + '">' + esc(c[0]) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
  }
  function cell(main, small) { return '<b>' + esc(main) + '</b>' + (small ? '<small>' + esc(small) + '</small>' : ''); }
  function btn(text, ghost) { return '<span class="btn2' + (ghost ? ' ghost' : '') + '">' + esc(text) + '</span>'; }

  /* The stewardship radar as the app draws it: Timeliness at the top, clockwise; cyan for the person, crimson for the building average. */
  function rpt(vals, r) {
    return vals.map(function (v, i) { var a = -Math.PI / 2 + i * 2 * Math.PI / 5, rr = r * v / 100; return (150 + rr * Math.cos(a)).toFixed(1) + ',' + (150 + rr * Math.sin(a)).toFixed(1); }).join(' ');
  }
  function radar(you, t, id) {
    var s = '<svg viewBox="-60 0 420 276" role="img" aria-label="Stewardship radar: ' + t + ' of 100, building average ' + total(BUILDING) + '">';
    [100, 66, 33].forEach(function (g) { s += '<polygon points="' + rpt([g, g, g, g, g], 108) + '" fill="none" stroke="rgba(255,255,255,.09)" stroke-width=".8"></polygon>'; });
    s += '<polygon points="' + rpt(BUILDING, 108) + '" fill="none" stroke="#D62839" stroke-width="1.2" stroke-linejoin="round"></polygon>';
    s += '<polygon' + (id ? ' id="' + id + '"' : '') + ' points="' + rpt(you, 108) + '" fill="rgba(165,243,252,.07)" stroke="#A5F3FC" stroke-width="1.5" stroke-linejoin="round"></polygon>';
    s += '<text' + (id ? ' id="' + id + 'Num"' : '') + ' x="150" y="161" text-anchor="middle" font-family="DM Sans,sans-serif" font-weight="700" font-size="60" fill="#ffffff" letter-spacing="-2.5">' + t + '</text>';
    DIMS.forEach(function (d, i) {
      var a = -Math.PI / 2 + i * 2 * Math.PI / 5, x = 150 + 126 * Math.cos(a), y = 150 + 126 * Math.sin(a);
      var anchor = Math.abs(x - 150) < 1 ? 'middle' : x < 150 ? 'end' : 'start';
      s += '<text x="' + x.toFixed(1) + '" y="' + (y + (y < 150 ? -6 : 14)).toFixed(1) + '" text-anchor="' + anchor + '" font-family="DM Sans,sans-serif" font-weight="500" font-size="11" fill="rgba(255,255,255,.55)">' + d + ' <tspan' + (id ? ' data-dim="' + i + '"' : '') + ' font-weight="700" fill="#ffffff">' + you[i] + '</tspan></text>';
    });
    return s + '</svg>';
  }
  function stewCard(j, sub, id) {
    var t = j.score;
    return '<div class="hd"><div><div class="k">Stewardship</div><div class="b">' + esc(sub) + '</div></div><span class="gs">' + (t >= 70 ? '✓ ' + (t >= 80 ? 'Good' : 'Fair') + ' standing' : t + ' of 100') + '</span></div>' +
      radar(j.dims, t, id) +
      '<div class="ft"><span><i></i>Building avg <b>' + total(BUILDING) + '</b></span><span class="up">+' + (t - j.prev) + ' this month</span></div>' +
      '<div class="dots"><s>‹</s><i class="on"></i><i></i><i></i><i></i><i></i><i></i><s>›</s></div>';
  }

  function hbtn(text, navy) { return '<span class="hbtn' + (navy ? ' navy' : '') + '">' + esc(text) + '</span>'; }
  function acts(list) { return '<span class="acts">' + list.join('') + '</span>'; }
  function tileX(tone, label, meta, body, action, cls) { return '<div class="tile ' + tone + (cls ? ' ' + cls : '') + '"><span class="lrow"><span class="l">' + esc(label) + '</span><span class="meta">' + meta + '</span></span>' + body + (action ? '<span class="a">' + action + '</span>' : '') + '</div>'; }
  function kv(k, v) { return '<span class="kv"><span>' + esc(k) + '</span><b>' + esc(v) + '</b></span>'; }
  function pbar(pct, mark) { return '<span class="pbar"><i style="width:' + pct + '%"></i>' + (mark !== undefined ? '<s style="left:' + mark + '%"></s>' : '') + '</span>'; }
  function val(big, small) { return '<span class="v">' + esc(big) + (small ? '<small>' + esc(small) + '</small>' : '') + '</span>'; }
  function ring(pct) { return '<svg width="34" height="34" viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" fill="none" stroke="#E3E8EE" stroke-width="3.5"></circle><circle cx="18" cy="18" r="15" fill="none" stroke="#155E75" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="94.2" stroke-dashoffset="' + (94.2 * (1 - pct / 100)).toFixed(1) + '" style="transform:rotate(-90deg);transform-origin:18px 18px"></circle><text x="18" y="21.5" text-anchor="middle" font-size="9" font-weight="700" fill="#0D1B2E">' + pct + '%</text></svg>'; }
  function box4(items) { return '<div class="kv4">' + items.map(function (b) { return '<div class="inner"><span class="lbl">' + esc(b[0]) + '</span><span class="val' + (b[3] ? ' ' + b[3] : '') + '">' + esc(b[1]) + '</span><span class="nt">' + esc(b[2]) + '</span></div>'; }).join('') + '</div>'; }
  var FUNDS_TABS = ['Overview', 'Income', ['Expenses', '2 to pay', 'navy'], 'Planning', 'Statements & taxes'];
  var FUNDS_ACTS = acts([hbtn('Record payment'), hbtn('Pay a bill'), '<span class="gear">⚙</span>']);

  var SCREENS = [
    { nav: 'Home', url: 'app.getonetwo.com/home', title: 'One feed, one next step', sub: 'Home turns the 45 obligations, the filings and every runbook step into cards for the right seat, in order. Do the step, the module records it, the score moves.',
      render: function (j) {
        return '<div class="mhd"><div class="t"><div><h5>Good morning, Alyssa</h5><div class="sub">Wednesday, November 11 · Corcoran Row Condominium</div></div>' + ptabs([['Feed', '3', 'ghost'], 'Calendar'], 'Feed', 'sm') + '</div>' +
          '<div class="chiprow">' + chip('red', 'Overdue · 1') + chip('plum', 'Votes open · 1') + chip('amber', 'Insurance expiring · 1') + '</div></div>' +
          '<div class="hgrid"><div class="hcol"><div class="tiles">' +
            tile('red', 'Reserves funded', '71', '%', '$112,400 set aside', 'Reserve plan', 'Open') +
            tile('teal', 'Collected', '100', '%', '0 units behind', 'Unit ledger', 'Open') +
            tile('grey', 'Open cases', '3', '', '1 waiting on others', 'Board Room', 'Open') + '</div>' +
            '<div class="c2"><div class="slrow"><span class="sl">Up next</span>' + chip('navy', '3') + '</div>' +
              frow(chip('red', '3d late'), 'DLCP biennial report', 'DC Code 29-102.11 · $300 fee · Secretary · in progress', chip('teal', '+3') + btn('Continue · 1 of 3')) +
              frow(chip('navy', 'Today'), 'Approve the annual meeting minutes', 'Drafted from the meeting record · 2 of 3 votes in', chip('teal', '+2') + btn('Approve')) +
              frow(chip('cyan', '12d'), 'Master insurance renewal', 'Policy expires Feb 15 · the 60-day window opened', chip('teal', '+2') + btn('Open the step')) +
              '<span class="lnk">Show all 3</span>' +
              '<div class="slrow" style="padding-top:4px"><span class="sl">Waiting on others</span>' + chip('ghost', '1') + '</div>' +
              frow(chip('ghost', 'Waiting'), 'Post November assessments', 'Priya N., Treasurer · due the 1st', btn('Nudge', true)) +
            '</div></div>' +
            '<div class="hcol"><div class="stew">' + stewCard(j, 'Your score as a board member, this year') + '</div>' +
            '<div class="c2"><span class="sl">Pulse</span>' +
              '<div class="pulse"><span class="av" style="background:#E8F0E8;color:#3A663A">PN</span><span class="tx"><b>Priya</b> · Month close <span>· October closed · Nov 3</span></span>' + chip('sage', '+Compliance') + '</div>' +
              '<div class="pulse"><span class="av" style="background:#E6F1F4;color:#155E75">ML</span><span class="tx"><b>Marcus</b> · Request answered <span>· unit 4A · 2 days</span></span>' + chip('teal', '+Timeliness') + '</div>' +
            '</div></div></div>';
      } },
    { nav: 'Community', url: 'app.getonetwo.com/community?tab=meetings', title: 'The meeting, from notice to minutes', sub: 'Notice goes out inside the legal window, quorum is counted at the door, and the minutes are drafted the same night and approved by a vote the owners can see.',
      render: function () {
        return header('Community', chip('ghost', 'Next meeting May 4'), ['Overview', ['Notices', '2', 'cyan'], ['Meetings', 'May 4'], 'Votes', ['Requests', '1', 'ghost'], 'Property log'], 'Meetings', acts([hbtn('Schedule a meeting', true)])) +
          '<div class="c2 grad"><div class="slrow"><span class="chiprow" style="align-items:center"><span class="sl">Next meeting</span>' + chip('sage', 'Notice sent Apr 3 · 31 days ahead') + '</span>' + acts([hbtn('Edit the agenda'), hbtn('Open', true)]) + '</div>' +
            '<span class="ct">Annual meeting · May 4, 19:00</span><span class="sub">Lobby and Zoom · open to all owners · 5 agenda items · 8 of 12 units have replied</span>' +
            box4([['Notice', 'Sent Apr 3', 'In-app and by email to every owner. Ten days’ notice per the bylaws and DC Code § 29-1101.'], ['Agenda', '5 items', 'Budget, elections, roof bids, bike room, visitor parking'], ['RSVP', '8 of 12 units', 'Board: 5 of 5 confirmed. Quorum is 7.'], ['Room', 'Lobby reserved', 'In person; the remote link is on the meeting.']]) +
            '<span class="caption">This item is also on Home and in Building › Obligations. Recording attendance clears all three.</span>' +
          '</div>' +
          '<div class="slrow">' + ptabs(['All meetings', 'Upcoming · 1', 'Past · 6', 'Board meetings', 'Owner meetings'], 'All meetings', 'sm') + '<span class="caption"><span class="lnk">Open the calendar</span> · Minutes archive in Documents</span></div>' +
          '<div class="c2"><span class="sl">Schedule</span><div class="c2 white" style="padding:2px 6px">' + table([['Meeting', '23%'], ['When and where', '19%'], ['Notice', '13%'], ['Agenda', '10%'], ['Attendance', '17%'], ['Minutes', '18%']], [
            [cell('Annual meeting', 'Open to owners · upcoming'), cell('May 4, 19:00', 'Lobby and Zoom'), chip('sage', 'Sent Apr 3'), cell('5 items'), cell('8 of 12 RSVP'), cell('After meeting')],
            [cell('Board meeting', 'Open to owners · completed'), cell('Mar 9, 19:00', 'Zoom'), cell('—'), cell('4 items'), cell('5 of 5 board · 3 of 12'), chip('amber', 'Awaiting approval')],
            [cell('Budget meeting', 'Open to owners · completed'), cell('Dec 2, 19:00', 'Lobby'), cell('—'), cell('5 items'), cell('5 of 5 board · 9 of 12'), cell('Approved Dec 9')]
          ]) + '</div></div>';
      } },
    { nav: 'Board Room', url: 'app.getonetwo.com/boardroom', title: 'What to do when', sub: '32 runbooks for the things with no date attached: the leak, the late owner, the records request. Every open case shows where it is and what it needs next, so nobody has to open it to know.',
      render: function () {
        return header('Board Room', chip('red', '1 overdue'), [['Ops', '3', 'navy'], ['Inbox', '1', 'amber'], ['Runbooks', '3 open', 'teal'], 'Outbox', ['Tasks', '2', 'teal'], 'Intercom'], 'Ops', acts([hbtn('New case', true)])) +
          '<div class="c2"><div class="slrow">' + ptabs(['All open', 'My tasks · 1', 'Overdue · 1', 'Funds', 'Building', 'People', 'Board'], 'All open', 'sm white') + '<span class="srch">Search title, id, unit, owner, assignee</span></div>' +
            '<div class="c2 white" style="padding:2px 6px">' + table([['Case', '24%'], ['Where it is', '23%'], ['Next', '18%'], ['Driver', '10%'], ['Due', '14%'], ['Priority', '11%']], [
              ['<b>Water intrusion · Unit 2B</b><small>c4 · Maintenance · opened Jul 14</small>', '<b>Step 3 of 5 · Decide responsibility</b><small>Work order</small>', cell('Board vote · bylaws 7.2 attached'), cell('President'), '<span class="red">Jul 20 · overdue</span>', '<span class="prio">Urgent</span>'],
              ['<b>Reserve study update</b><small>c7 · Funds · opened Nov 1</small>', '<b>Step 2 of 8 · Collect bids</b><small>Reserve study update</small>', cell('Three bids from the vendor list'), cell('Treasurer'), cell('Dec 15'), '<span class="prio amber">High</span>'],
              ['<b>Hallway light out · Unit 4A</b><small>iss-3 · Resident request · opened Nov 10</small>', '<b>Step 2 of 4 · Acknowledge</b><small>Resident request</small>', cell('Reply within 48 hours'), cell('Marcus L.'), cell('Nov 12'), '<span class="prio ghost">Medium</span>'],
              ['<b>Spending request · Lobby camera</b><small>c9 · Strategic · opened Nov 8 · $4,200</small>', '<b>Step 2 of 4 · Board votes</b><small>Spending request</small>', cell('Board vote · approve or deny'), cell('Treasurer'), cell('—'), '<span class="prio ghost">Medium</span>'],
              ['<b>Vendor onboarding · Apex Roofing</b><small>c10 · Administrative · opened Nov 6</small>', '<b>Step 2 of 4 · Collect the W-9</b><small>Vendor onboarding and W-9</small>', cell('Ask Apex Roofing for a W-9'), cell('Secretary'), cell('—'), '<span class="prio ghost">Medium</span>']
            ]).replace('<table class="tb">', '<table class="tb wrap3">').replace('<tr>', '<tr class="late">') + '</div>' +
            '<span class="caption">Same list as Daily Operations, with “Where it is” and “Next” added so nobody has to open a case to know what it needs. Requests keep the 14-day clock, upvotes and convert-to-case.</span>' +
          '</div>';
      } },
    { nav: 'Funds', url: 'app.getonetwo.com/funds', title: 'Books that close every month', sub: 'Assessments post themselves, payments land in the ledger, the month closes on the 1st and every owner gets a statement they can read. Your accountant gets the ledger.',
      render: function () {
        return header('Funds', chip('sage', 'Healthy · 92'), FUNDS_TABS, 'Overview', FUNDS_ACTS) +
          '<div class="tiles rich">' +
            tileX('navy', 'This month', 'Income ›', val('3.2', 'months of expenses in cash') + '<span class="m">$31,420 operating · $9,840 a month out</span><span class="prow">' + pbar(100) + '<b>12 of 12 paid</b></span><span class="m">$0 outstanding</span><div class="stat3"><div>Collected<b>$9,840</b></div><div>Card or bank<b>9 units</b></div><div>By check<b>3 units</b></div></div>', '<span>2 bills · $1,215 waiting</span><b>Approve</b>') +
            tileX('grey', 'This year', 'Planning ›', val('78%', 'of budget used') + '<span class="m">80% expected by now · $98,500 of $126,000</span><div class="bars">' + [30, 60, 52, 58, 64, 55, 70, 62, 66, 58, 0, 0].map(function (h, i) { return '<i style="height:' + (h || 22) + '%" class="' + (h ? '' : 'g') + '"></i>'; }).join('') + '</div><span class="axis"><span>Jan</span><span>Nov</span><span>Dec</span></span>', '<span>14 of 15 lines on track</span><b>Budget</b>') +
            tileX('grey', 'Ahead', 'Reserve plan ›', '<span class="ringrow">' + ring(71) + '<span style="min-width:0;display:flex;flex-direction:column;gap:3px">' + val('2031', 'next big repair') + '<span class="m">$112,400 of $158,000 · $1,100 a month</span></span></span><span class="tl"><i style="left:0%"></i><i style="left:40%"></i><i class="g" style="left:72%"></i><i class="g" style="left:100%"></i></span><span class="axis"><span>now</span><span>Boiler 2028</span><span>Roof 2031</span><span>Elevator 2034</span></span>', '<span>Roof · $48,000 · $1,100 a month</span><b>Lever</b>') +
          '</div>' +
          '<div class="chiprow" style="align-items:center"><span style="font-size:11px;font-weight:600;margin-right:4px">Done for you this month</span>' + chip('sage', '✓ Billing · dues on the 1st') + chip('sage', '✓ Late fees · $25 after 15 days') + chip('sage', '✓ Reserve transfer · $1,100 a month') + '</div>' +
          '<div class="c2"><span class="ct">The next twelve months</span><div class="chiprow" style="gap:8px">' +
            '<div class="inner" style="flex:1;flex-direction:row;align-items:center;gap:8px;min-width:0"><span style="font-size:11px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><b>Dec 2</b> · 2027 budget vote <span style="color:#5F6C7B">· owners notified Nov 2</span></span>' + chip('plum', 'Needs the vote') + '</div>' +
            '<div class="inner" style="flex:1;flex-direction:row;align-items:center;gap:8px;min-width:0"><span style="font-size:11px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><b>Feb 15</b> · Master policy renewal <span style="color:#5F6C7B">· $6,200/yr</span></span>' + chip('amber', 'Renewal') + '</div>' +
          '</div><span class="caption">Each of these has a runbook behind it. The steps arrive as Home cards when they are due; nothing here needs you today.</span></div>';
      } },
    { nav: 'Funds', url: 'app.getonetwo.com/funds?tab=planning', title: 'The roof is 2031. The reserve knows.', sub: 'This year’s budget against actual, next year’s dues to decide, and a reserve with a target to match. The one lever that matters, the monthly contribution, is a number you can move.',
      render: function () {
        return header('Funds', chip('sage', 'Healthy · 92'), FUNDS_TABS, 'Planning', FUNDS_ACTS) +
          '<div class="tiles rich">' +
            tileX('grey', 'This year · budget', 'through Oct 31', val('78%', 'used · 80% expected by now') + pbar(78, 80) + kv('Spent', '$98,500 of $126,000') + kv('On track', '14 of 15 lines'), '<span>Every line inside its budget</span>' + chip('sage', 'On track'), 'sel') +
            tileX('navy', '2027 budget · decide', chip('ghost', 'Computed'), val('$588', 'dues from January, or $853 or $420') + kv('Owner vote', 'opens when sent') + kv('Board vote', 'Dec 2') + kv('Adopt by', 'Jan 1'), '<span>Pick the dues number · the three options</span><b>Decide</b>') +
            tileX('teal', 'Reserves · roof', 'study update due Jun 2027', val('71%', '$112,400 of $158,000, due 2031') + kv('On schedule at $1,100 a month', '$0 short') + kv('Roof · $48,000', '71% funded'), '<span>Set the monthly contribution · $1,100 today</span><b>Lever</b>') +
          '</div><span class="caption">Tap a tile to open its detail below. The other two stay one tap away.</span>' +
          '<div class="c2"><div class="slrow"><span class="ct">Budget against actual, 2026<small>15 lines · through Oct 31</small></span>' + acts([ptabs(['Biggest 8', 'Over · 1', 'All 15'], 'Biggest 8', 'sm white'), hbtn('Add a budget line')]) + '</div>' +
            '<div class="inner flow" style="flex-direction:row"><span>Where the dues go</span>' + chip('ghost', 'Dues $118,080') + '<span class="arr">→</span>' + chip('navy', 'Reserves $13,200 · 11%') + '<span class="arr">→</span>' + chip('ghost', 'The 15 lines $126,000 · 100%') + '<span class="end lnk">Set on Reserves ›</span></div>' +
            '<div class="c2 white" style="padding:2px 6px">' + table([['Budget line', '26%'], ['Budget', '11%'], ['Spent', '11%'], ['Left', '11%'], ['Used', '18%'], ['Status', '17%'], ['', '6%']], [
              [cell('Insurance', '5040'), cell('$24,000'), cell('$20,100'), cell('$3,900'), pbar(84, 80), chip('sage', 'On track · 84%'), '<span class="rowmenu">⋯</span>'],
              [cell('Snow removal', '5070'), cell('$3,000'), cell('$3,400'), cell('−$400'), pbar(100, 80), chip('red', 'Over · 113%'), '<span class="rowmenu">⋯</span>']
            ]) + '</div></div>';
      } },
    { nav: 'Building', url: 'app.getonetwo.com/building?tab=obligations', title: 'Every obligation, with its receipt', sub: 'The 45 obligations the DC Condominium Act and DLCP put on every board, each with a seat, a date, the runbook that gets it done and the proof it was. Seven years of records in the Archive.',
      render: function () {
        return header('Corcoran Row Condominium', chip('teal', 'Building score 94 · Good') + chip('sage', 'Insurance · all current'), ['Overview', 'Documents', ['Obligations', '3', 'navy'], 'Contracts', 'Directory', 'Archive'], 'Obligations') +
          ptabs(['This month', 'By role', 'By category', 'Filings · 7', 'Ongoing · 12', 'Duties and roles'], 'This month', 'sm') +
          '<div class="stat4">' +
            '<div class="c2 navy"><span class="lbl">Met</span><span class="num">38<small>of 45</small></span><span class="nt">0 overdue</span></div>' +
            '<div class="c2 teal"><span class="lbl">In progress</span><span class="num">4</span><span class="nt">each one is a Home card for its role</span></div>' +
            '<div class="c2"><span class="lbl">Auto-verified by documents</span><span class="num">9</span><span class="nt">bylaws, policies, insurance on file</span></div>' +
            '<div class="c2 cyan"><span class="lbl">Board checklist</span><span class="num">94<small>%</small></span><span class="nt">feeds Oversight for board members</span></div>' +
          '</div>' +
          '<div class="c2"><div class="slrow"><span class="sl">November</span><span class="caption">Sources: DC Code § 29-1101 et seq. · Bylaws on file · CC&amp;Rs on file · Rules on file · 4 policies</span></div>' +
            '<div class="c2 white" style="padding:2px 6px">' + table([['Obligation', '23%'], ['Role', '10%'], ['Due', '8%'], ['How it gets done', '18%'], ['Status', '18%'], ['', '23%']], [
              [cell('Board meeting notice', 'g3 · governance · DC Code § 29-1101'), cell('Secretary'), cell('Nov 20'), cell('Board meeting cycle · auto'), chip('sage', 'Met · Nov 5'), hbtn('View')],
              [cell('Reserve transfer posted', 'f4 · financial · bylaws 9.1'), cell('Treasurer'), cell('Nov 1'), cell('Automatic · $1,100 on the 1st'), chip('sage', 'Met · receipt'), hbtn('View')],
              [cell('Annual budget adopted', 'f1 · financial · DC Code § 29-1135'), cell('Treasurer'), cell('Dec 2'), cell('Annual budget runbook · 7 of 9'), chip('teal', 'In progress · 21d'), hbtn('Continue', true) + hbtn('Mark done')],
              [cell('1099 vendor list reviewed', 'rf7 · filing · IRS'), cell('Treasurer'), cell('Dec 31'), cell('Filing runbook · with proof'), chip('ghost', 'Upcoming · 50d'), hbtn('Start', true) + hbtn('Mark filed')]
            ]) + '</div></div>';
      } }
  ];

  var job = 0, auto = !reduce, inView = true;
  function renderJobs() {
    el('jobs').innerHTML = JOBS.map(function (j, i) {
      return '<button type="button" class="job' + (i === job ? ' on' : '') + '" data-job="' + i + '" aria-pressed="' + (i === job) + '">' +
        '<span style="font-family:\'Fraunces\',Georgia,serif;font-size:22px;font-weight:700;color:#D62839;width:28px;flex:none">' + (i + 1) + '</span>' +
        '<span style="display:flex;flex-direction:column;gap:3px;flex:1;min-width:0"><span style="font-weight:600;font-size:16px">' + esc(j.title) + '</span><span class="sub" style="font-size:13px;color:#4b5a6b">' + esc(j.sub) + '</span></span>' +
        '<span class="pill" style="background:#f4f6f9;color:#155E75;border:1px solid #e3e8ee">' + esc(j.area) + '</span></button>';
    }).join('');
    el('autoLabel').textContent = auto ? 'Playing, 4 seconds a job, six jobs' : 'Paused';
    el('autoBtn').textContent = auto ? 'Pause' : 'Play';
  }
  /* A radar tweens from one shape to the next, so a score is seen to move. Returns a stop function that gives the shape it reached. */
  function tweenRadar(id, from, to, ms, delay) {
    var poly = el(id), num = el(id + 'Num'), spans = poly.ownerSVGElement.querySelectorAll('[data-dim]'), start = null, raf = 0, cur = from.slice();
    function paint(d) { poly.setAttribute('points', rpt(d, 108)); num.textContent = total(d); for (var i = 0; i < 5; i++) spans[i].textContent = Math.round(d[i]); }
    if (reduce || !window.requestAnimationFrame) { paint(to); return function () { return to.slice(); }; }
    paint(cur);
    function frame(ts) {
      if (start === null) start = ts + (delay || 0);
      var p = Math.max(0, Math.min(1, (ts - start) / ms)), e = 1 - Math.pow(1 - p, 3);
      cur = from.map(function (f, i) { return f + (to[i] - f) * e; });
      paint(cur);
      if (p < 1) raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return function () { cancelAnimationFrame(raf); return cur; };
  }
  var stripDims = BASE.slice(), stopStrip = null;
  function renderStrip(j) {
    if (stopStrip) stripDims = stopStrip();
    el('stripStew').innerHTML = stewCard(j, 'The board, this year', 'stripPoly');
    var from = stripDims.slice();
    stripDims = j.dims.slice();
    stopStrip = tweenRadar('stripPoly', from, j.dims, 700);
  }
  /* The hero card: the same stewardship card, climbing to 82 on load. */
  var HERO = [82, 78, 90, 90, 80];
  if (el('heroStew')) {
    el('heroStew').innerHTML = stewCard({ dims: HERO, score: total(HERO), prev: total(HERO) - 4 }, 'Corcoran St NW \u00B7 the board, this year', 'heroPoly');
    tweenRadar('heroPoly', [70, 60, 80, 80, 70], HERO, 1800, 300);
  }
  function renderScene() {
    var j = JOBS[job], t = SCREENS[job];
    Array.prototype.forEach.call(document.querySelectorAll('.appnavlinks [data-nav]'), function (n) { n.className = n.getAttribute('data-nav') === t.nav ? 'on' : ''; });
    el('shotUrl').textContent = t.url;
    el('shotBody').innerHTML = t.render(j);
    el('shotTitle').textContent = t.title; el('shotSub').textContent = t.sub;
    el('sceneEffect').textContent = j.effect;
    renderStrip(j);
    el('areas').innerHTML = DIMS.map(function (name, k) { var hot = j.moved.indexOf(name) >= 0; return chip(hot ? 'cyan' : 'ghost', name + ' ' + j.dims[k] + (hot ? ' · moving' : '')); }).join('');
    var body = document.querySelector('.appbody'); body.style.animation = 'none'; void body.offsetWidth; body.style.animation = '';
  }
  function setJob(i, fromUser) { job = i; if (fromUser) auto = false; renderJobs(); renderScene(); }
  el('jobs').addEventListener('click', function (e) { var b = e.target.closest('[data-job]'); if (b) setJob(+b.getAttribute('data-job'), true); });
  el('autoBtn').addEventListener('click', function () { auto = !auto; renderJobs(); });
  setInterval(function () { if (auto && inView) setJob((job + 1) % JOBS.length, false); }, 4000);
  if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { inView = en[0].isIntersecting; }, { threshold: 0.2 }).observe(el('inside'));
  renderJobs(); renderScene();
  var NAVS = ['Home', 'Building', 'Community', 'Funds', 'Board Room'];
  el('mstack').innerHTML = JOBS.map(function (j, i) {
    var t = SCREENS[i];
    return '<div class="mcard" style="z-index:' + (i + 1) + '"><div class="mh"><span class="n">' + (i + 1) + '</span><span style="min-width:0"><span class="jt">' + esc(j.title) + '</span><span class="js">' + esc(j.sub) + '</span></span></div>' +
      '<div class="browser"><div class="chrome"><span class="dot"></span><span class="dot"></span><span class="dot"></span><span class="url">' + esc(t.url) + '</span></div>' +
      '<div class="appnav"><img src="/onetwo-mark.webp" alt="" style="width:28px;height:28px;object-fit:contain"><span class="appnavlinks">' + NAVS.map(function (n) { return '<span class="' + (n === t.nav ? 'on' : '') + '">' + n + '</span>'; }).join('') + '</span><span class="appwho"><span class="role">Corcoran Row</span><span class="av">AS</span></span></div>' +
      '<div class="appbody">' + t.render(j) + '</div></div>' +
      '<div class="mf"><span>' + esc(j.effect) + '</span><span class="sc">' + j.score + '</span></div></div>';
  }).join('');

  /* ---------- Feature spotlight: four mocks drawn with the same parts as the screens above ---------- */
  function spot(id, url, html) { var n = el(id); if (n) n.innerHTML = '<div class="chrome"><span class="dot"></span><span class="dot"></span><span class="dot"></span><span class="url">' + esc(url) + '</span></div><div class="appbody">' + html + '</div>'; }
  spot('spot1', 'app.getonetwo.com/boardroom',
    '<div class="stage"><span class="ct">Open cases, by stage</span><span class="chiprow">' + chip('teal', 'Pre-legal · 3') + chip('navy', 'Self-directed · 1') + chip('red', 'Counsel · 1') + '</span></div>' +
    '<div class="kv3">' +
      '<div class="inner"><span class="lbl">1 · Pre-legal</span><span class="val">Notice, reminder, fee, cure period</span><span class="nt">Most end here. Most of it runs itself.</span></div>' +
      '<div class="inner"><span class="lbl">2 · Self-directed legal</span><span class="val">Certified demand, hearing, lien, Small Claims</span><span class="nt">Drafted from the file. The board votes.</span></div>' +
      '<div class="inner"><span class="lbl">3 · Legal escalation</span><span class="val">One packet to counsel</span><span class="nt">Only if the board decides.</span></div>' +
    '</div>' +
    '<div class="c2 white" style="padding:2px 6px">' + table([['Case', '30%'], ['Runbook', '20%'], ['Stage', '22%'], ['Next', '28%']], [
      [cell('Unit 203 · $1,425 past due', 'Opened at 30 days past due'), cell('Collections'), chip('navy', 'Self-directed'), cell('Record the lien', 'Secretary · notice drafted')],
      [cell('Unit 4A · balcony enclosure', 'Flagged at the fall inspection'), cell('Covenant violation'), chip('teal', 'Pre-legal'), cell('Cure period ends Dec 1', 'Notice sent certified Nov 1')],
      [cell('Unit 2B · water intrusion', 'Reported by the owner Jul 14'), cell('Work order'), chip('teal', 'Pre-legal'), cell('Decide responsibility', 'Bylaws 7.2 attached')],
      [cell('Lobby flood · $38,000 loss', 'Reported Sep 9'), cell('Insurance claim'), chip('red', 'Counsel'), cell('Coverage dispute with counsel', 'Packet sent Nov 3')],
      [cell('Unit 5C · records request', 'Asked Oct 20'), cell('Records request'), chip('sage', 'Resolved'), cell('Answered in 3 days', 'DC Code § 42-1903.14')]
    ]) + '</div>' +
    '<span class="caption">Each runbook knows its path. A case moves up a stage only on the date the bylaws and DC Code set, never sooner, and the board decides every step that needs a vote.</span>');
  spot('spot2', 'app.getonetwo.com/my-unit/pay',
    '<div class="tiles" style="grid-template-columns:repeat(2,minmax(0,1fr))">' +
      tileX('navy', 'Balance', 'Unit 203', val('$1,425') + '<span class="m">$1,400 dues and charges · $25 late fee</span>', '<span>Pay by bank or card</span><b>Pay $1,425</b>') +
      tileX('grey', 'Monthly dues', 'Autopay on', val('$475') + '<span class="m">Due on the 1st · autopay takes it unless you pay early</span>', '<span>Statements · 12 months</span><b>Open</b>') +
    '</div>' +
    '<div class="c2"><div class="slrow"><span class="sl">Pay</span>' + ptabs(['Bank account', 'Card'], 'Bank account', 'sm white') + '</div>' +
      '<div class="inner"><span class="ttl">Chase · checking •••• 4821</span><span class="why">Pays $1,425 today and keeps autopay on for the 1st. Receipt by email; the ledger and your statement update the moment it clears.</span><div class="btns">' + btn('Pay $1,425') + btn('Set up a payment plan', true) + '</div></div>' +
    '</div>' +
    '<div class="c2"><span class="sl">What the board never touches</span><div class="chiprow">' + chip('sage', '✓ Assessments posted on the 1st · 12 of 12') + chip('sage', '✓ Late fee · $25 after 15 days') + chip('sage', '✓ Reserve transfer · $1,100') + chip('sage', '✓ Payment matched to the ledger') + chip('sage', '✓ 30 days past due opens collections') + '</div>' +
    '<span class="caption">Deposits go to the association’s own bank through Stripe. Vendors are paid at their price.</span></div>');
  spot('spot3', 'app.getonetwo.com/boardroom?tab=outbox',
    '<div class="c2"><div class="slrow"><span class="sl">Outbox</span>' + ptabs(['All · 4', 'Drafts · 1', 'Sent', 'Delivered'], 'All · 4', 'sm white') + '</div>' +
      '<div class="c2 white" style="padding:2px 6px">' + table([['Letter', '27%'], ['To', '15%'], ['How', '30%'], ['Status', '28%']], [
        [cell('Second notice · Unit 203', 'Collections runbook · statement attached'), cell('1 owner'), chip('navy', 'Certified · return receipt'), chip('sage', 'Delivered Dec 23 · receipt filed')],
        [cell('Draft budget, 30-day notice', 'Annual budget runbook'), cell('12 owners'), chip('ghost', 'Portal + email · 9') + chip('navy', 'First class · 3'), chip('sage', 'Sent Nov 2 · $4.44 postage')],
        [cell('Annual meeting notice', 'Board meeting cycle · inside the window'), cell('12 owners'), chip('ghost', 'Portal + email · 12'), chip('sage', 'Sent Apr 3 · 31 days ahead')],
        [cell('Election results', 'Elections runbook'), cell('12 owners'), chip('ghost', 'Portal + email · 9') + chip('navy', 'First class · 3'), chip('amber', 'Draft · needs approval')]
      ]) + '</div></div>' +
    '<div class="c2"><span class="sl">How a letter goes out</span>' +
      step('done', 'Filled from the template', 'Names, amounts, dates and the bylaw clause · automated') +
      step('done', 'Approved by the board', 'One tap on the Home card · President') +
      step('done', 'Posted, emailed, printed and mailed', 'Portal and email for everyone · paper for the three who want it · certified when the law or the runbook says so') +
      step('done', 'Filed with its proof', 'The PDF, the USPS tracking and the delivery scan, in the Archive against the obligation') +
    '</div>');
  spot('spot4', 'app.getonetwo.com/boardroom?tab=runbooks',
    '<div class="stage"><span class="ct">Runbooks</span><span class="chiprow">' + chip('navy', '32 runbooks') + chip('teal', '3 open now') + chip('sage', '24 run on their own') + '</span></div>' +
    '<div class="c2 white" style="padding:2px 6px">' + table([['Runbook', '24%'], ['Starts when', '34%'], ['Automated', '16%'], ['Right now', '26%']], [
      [cell('Month close'), cell('The 1st of each month'), chip('teal', '2 of 5'), chip('sage', 'October closed Nov 3')],
      [cell('Insurance renewal'), cell('60 days before a policy expires'), chip('teal', '2 of 5'), chip('cyan', 'Starts Dec 17 \u00B7 master policy')],
      [cell('Biennial report, 1120-H, D-20'), cell('45 days before each due date'), chip('ghost', 'You sign'), chip('teal', 'Open \u00B7 1120-H, 4 of 7')],
      [cell('Collections'), cell('30 days past due'), chip('teal', '2 of 5'), chip('teal', 'Open \u00B7 Unit 203')],
      [cell('Annual budget'), cell('90 days before the fiscal year'), chip('teal', '2 of 9'), chip('teal', 'Open \u00B7 step 7 of 9')],
      [cell('Elevator inspection'), cell('Certificate expiry, 60 days out'), chip('teal', '4 of 6'), chip('ghost', 'Next May 1')],
      [cell('Vendor onboarding and W-9'), cell('A vendor is paid the first time'), chip('teal', '3 of 4'), chip('sage', 'Apex Roofing \u00B7 done')],
      [cell('Snow and ice'), cell('First forecast under 32\u00B0F'), chip('teal', '3 of 3'), chip('ghost', 'Watching the forecast')],
      [cell('Resident request'), cell('A request arrives'), chip('teal', '2 of 4'), chip('ghost', 'None waiting')]
    ]) + '</div>' +
    '<span class="caption">Every runbook starts on its own trigger, does the steps it can, and puts a Home card in front of the right board member only to sign, pay or decide. Switch any of them off; the step becomes yours.</span>');

  el('menuBtn').addEventListener('click', function () { var m = el('mobileMenu'); var open = !m.classList.contains('open'); m.classList.toggle('open', open); this.setAttribute('aria-expanded', open); });
  el('mobileMenu').addEventListener('click', function (e) { if (e.target.tagName === 'A') { el('mobileMenu').classList.remove('open'); } });

  /* ---------- Pricing ---------- */
  var PRICE = { sm: [179, 1790], fa: [279, 2790], oncallSm: [249, 2490], oncallFa: [499, 4990], pm: [79, 790] };
  var plan = 'sm', interval = 'monthly';
  try { plan = sessionStorage.getItem('ot_plan') || plan; interval = sessionStorage.getItem('ot_interval') || interval; } catch (e) {}
  function money(n) { return n.toLocaleString('en-US'); }
  function renderPricing() {
    var ann = interval === 'annual', i = ann ? 1 : 0, fa = plan === 'fa';
    el('segMonthly').className = 'seg' + (ann ? '' : ' on');
    el('segAnnual').className = 'seg' + (ann ? ' on' : '');
    el('planSm').className = 'plancard' + (fa ? '' : ' on');
    el('planFa').className = 'plancard' + (fa ? ' on' : '');
    el('planSm').querySelector('.plan-selected').hidden = fa;
    el('planFa').querySelector('.plan-selected').hidden = !fa;
    el('planFa').querySelector('.plan-hint').hidden = fa;
    document.querySelector('[data-price="sm"]').textContent = money(PRICE.sm[i]);
    document.querySelector('[data-price="fa"]').textContent = money(PRICE.fa[i]);
    document.querySelector('[data-price="oncall"]').textContent = money((fa ? PRICE.oncallFa : PRICE.oncallSm)[i]);
    document.querySelector('[data-price="pm"]').textContent = money(PRICE.pm[i]);
    Array.prototype.forEach.call(document.querySelectorAll('[data-per]'), function (n) { n.textContent = ann ? ' a year' : ' a month'; });
    el('planName').textContent = fa ? 'Plus Facilities' : 'Self-Managed';
    el('onCallHours').textContent = fa ? '5' : '2';
    Array.prototype.forEach.call(document.querySelectorAll('.plan-cta'), function (a) {
      a.href = a.href.replace(/interval=\w+/, 'interval=' + interval);
    });
    try { sessionStorage.setItem('ot_plan', plan); sessionStorage.setItem('ot_interval', interval); } catch (e) {}
  }
  el('segMonthly').addEventListener('click', function () { interval = 'monthly'; renderPricing(); });
  el('segAnnual').addEventListener('click', function () { interval = 'annual'; renderPricing(); });
  el('planSm').addEventListener('click', function (e) { if (e.target.closest('a')) return; plan = 'sm'; renderPricing(); });
  el('planFa').addEventListener('click', function (e) { if (e.target.closest('a')) return; plan = 'fa'; renderPricing(); });
  renderPricing();

  /* ---------- Compare table ---------- */
  var CHECK = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#155E75" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-label="Included"><path d="M20 6 9 17l-5-5"/></svg>';
  var ROWS = [
    ['Core governance'],
    ['Runbook of 45 DC obligations with due dates, owners and how-tos', 1], ['Home feed, calendar and the stewardship score', 1], ['Meetings from notice to minutes, quorum, agendas', 1], ['Elections, votes and resolutions online', 1], ['Board roles, responsibilities and the Role Charter owners can see', 1], ['AI advisor trained on the DC Condominium Act', 1],
    ['Money and runbooks'],
    ['Funds: general ledger, monthly close, financial statements', 1], ['Online assessment payments and owner balances', 1], ['Invoice-first money out, work orders, vendor contracts', 1], ['1099s prepared and e-filed', 0], ['32 runbooks: late owners, repairs, records requests, special assessments and more', 1], ['Book cleaners and handypeople through TaskRabbit, no 1099', 1],
    ['Building and records'],
    ['Units, owners, documents, insurance policies', 1], ['Asset registry with replacement year, cost and reserve balance against target', 1], ['The Archive: seven years of minutes, notices, letters and proof', 1], ['Inspection and permit calendar: elevator, pool, fire systems, boiler', 0], ['Reserve study tools, component schedules and funding scenarios', 0], ['Bids workflow and insurance claims workflow', 0],
    ['Community and communication'],
    ['Owner portal with statements, documents and requests', 1], ['Letters and notices mailed from the app, postage at cost', 1], ['Amenity reservations and rules', 0],
    ['People and roles'],
    ['Board members and owners, unlimited', 1], ['Staff role for your porter, super or concierge', 0]
  ];
  el('compareBody').innerHTML = ROWS.map(function (r) {
    if (r.length === 1) return '<tr><td colspan="3" style="padding:18px 8px 6px;font-size:12px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#155E75">' + esc(r[0]) + '</td></tr>';
    return '<tr><td style="padding:10px 8px;border-top:1px solid #eef1f5">' + esc(r[0]) + '</td><td style="text-align:center;padding:10px 8px;border-top:1px solid #eef1f5">' + (r[1] ? CHECK : '<span style="color:#c9d2dc">·</span>') + '</td><td style="text-align:center;padding:10px 8px;border-top:1px solid #eef1f5">' + CHECK + '</td></tr>';
  }).join('');
  el('compareToggle').addEventListener('click', function () {
    var open = el('compare').hidden;
    el('compare').hidden = !open;
    this.setAttribute('aria-expanded', open);
    this.firstChild.textContent = open ? 'Hide the full list ' : 'See every feature ';
    el('compareChevron').setAttribute('d', open ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6');
  });

  /* ---------- Reveal on scroll (stamp) ---------- */
  if ('IntersectionObserver' in window && !reduce) {
    var stamp = document.querySelector('.stamp');
    stamp.style.animationPlayState = 'paused';
    new IntersectionObserver(function (en, io) { if (en[0].isIntersecting) { stamp.style.animationPlayState = 'running'; io.disconnect(); } }, { threshold: 0.4 }).observe(stamp);
  }
})();

(function(){
  document.addEventListener('click', function(e) {
    var btn = e.target.closest('[data-cta]');
    if (!btn || typeof mixpanel === 'undefined') return;
    var loc = btn.getAttribute('data-cta') || 'unknown';
    var plan = ''; try { plan = sessionStorage.getItem('ot_plan') || ''; } catch(e) {}
    var interval = ''; try { interval = sessionStorage.getItem('ot_interval') || ''; } catch(e) {}
    mixpanel.track('cta_click', { location: loc, plan: plan, interval: interval });
  });
})();

/* Contact panel. Posts to the contact-form edge function, which holds the
   team inbox address server-side; nothing here knows where mail goes. */
(function () {
  var panel = document.getElementById('contactPanel');
  if (!panel || typeof panel.showModal !== 'function') return; // old browsers keep the mailto links
  var form = document.getElementById('contactForm');
  var email = document.getElementById('cpEmail');
  var topic = document.getElementById('cpTopic');
  var msg = document.getElementById('cpMsg');
  var submit = document.getElementById('cpSubmit');
  var alertBox = document.getElementById('cpAlert');
  var alertText = document.getElementById('cpAlertText');
  var success = document.getElementById('cpSuccess');
  var endpoint = form.getAttribute('data-endpoint') || '';
  var openedAt = 0;
  var opener = null;

  var HINTS = {
    demo: 'Tell us about your building and when a walkthrough would suit the board.',
    pricing: 'Which plan are you weighing, and what would you need it to cover?',
    'switch': 'When does your current management contract end? We can help plan the handoff.',
    owner: 'What would you like to see about your building?',
    other: 'How can we help?'
  };
  function setHint() { msg.placeholder = HINTS[topic.value] || ''; }
  topic.addEventListener('change', setHint);
  setHint();

  function fieldError(input, errId, text) {
    var err = document.getElementById(errId);
    err.textContent = text || '';
    if (text) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
  }
  function clearErrors() {
    fieldError(email, 'cpEmailErr'); fieldError(topic, 'cpTopicErr'); fieldError(msg, 'cpMsgErr');
    alertBox.hidden = true;
  }
  function showAlert(text) { alertText.textContent = text; alertBox.hidden = false; }

  function open(e) {
    if (e) e.preventDefault();
    opener = document.activeElement;
    var menu = document.getElementById('mobileMenu');
    if (menu && menu.classList.contains('open')) { menu.classList.remove('open'); document.getElementById('menuBtn').setAttribute('aria-expanded', 'false'); }
    if (!success.hidden) { success.hidden = true; form.hidden = false; form.reset(); setHint(); }
    clearErrors();
    openedAt = Date.now();
    panel.showModal();
    email.focus();
  }
  function close() { panel.close(); }
  panel.addEventListener('close', function () { if (opener && opener.focus) opener.focus(); });
  panel.addEventListener('click', function (e) { if (e.target === panel) close(); }); // backdrop
  document.querySelectorAll('[data-contact-open]').forEach(function (b) { b.addEventListener('click', open); });
  panel.querySelectorAll('[data-contact-close]').forEach(function (b) { b.addEventListener('click', close); });
  if (location.hash === '#contact') open();

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    clearErrors();
    var v = { email: email.value.trim(), topic: topic.value, message: msg.value.trim() };
    var bad = false;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email)) { fieldError(email, 'cpEmailErr', 'That email looks incomplete. Check the part after the @.'); bad = true; }
    if (v.message.length < 2) { fieldError(msg, 'cpMsgErr', 'Add a sentence so we know where to start.'); bad = true; }
    if (bad) { (email.getAttribute('aria-invalid') ? email : msg).focus(); return; }
    if (endpoint.indexOf('%') !== -1 || endpoint.indexOf('http') !== 0) { showAlert('The form is not connected yet. Email hello@getonetwo.com instead.'); return; }

    submit.disabled = true; submit.textContent = 'Sending…';
    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: v.email, topic: v.topic, message: v.message, website: document.getElementById('cpWebsite').value, elapsed_ms: Date.now() - openedAt })
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) { return { status: res.status, data: data }; });
    }).then(function (r) {
      if (r.data && r.data.ok) {
        document.getElementById('cpSentTo').textContent = v.email;
        form.hidden = true; success.hidden = false;
        document.getElementById('cpSuccessTitle').focus();
        if (typeof mixpanel !== 'undefined') mixpanel.track('contact_submitted', { topic: v.topic });
        return;
      }
      var fe = (r.data && r.data.fieldErrors) || {};
      if (fe.email) fieldError(email, 'cpEmailErr', fe.email);
      if (fe.topic) fieldError(topic, 'cpTopicErr', fe.topic);
      if (fe.message) fieldError(msg, 'cpMsgErr', fe.message);
      if (r.status === 429) showAlert('That is a lot of messages in a short time. Try again in an hour, or email hello@getonetwo.com.');
      else if (!fe.email && !fe.topic && !fe.message) showAlert('We could not send that just now. Try again, or email hello@getonetwo.com.');
    }).catch(function () {
      showAlert('We could not reach the server. Check your connection, or email hello@getonetwo.com.');
    }).then(function () {
      submit.disabled = false; submit.textContent = 'Send';
    });
  });
})();
