/* Script for the interactive prototype (ux-prototype.html).
   Kept in its own file, not inline in the page, so the Content Security
   Policy in vercel.json can forbid inline scripts and handlers. */
/* ===== MOCK DATA ===== */
const D={
  building:{name:'Maplewood Terrace HOA',address:'742 Evergreen Ave, Portland OR 97201',units:24,yearBuilt:1998,healthGrade:'B+',amenities:['Pool','Gym','Rooftop Deck','Package Room','EV Charging']},
  user:{name:'Jane Smith',initials:'JS',role:'Board President'},
  actionItems:[
    {id:'ai-1',icon:'&#9888;',bg:'var(--accent-50)',title:'Vote on emergency pipe repair',meta:'$12,400 — needs 1 more vote to pass',view:'money',tab:'spending',badge:'Urgent',badgeCls:'pill-red'},
    {id:'ai-2',icon:'&#128176;',bg:'var(--amber-50)',title:'3 units have outstanding balances (60+ days)',meta:'$4,200 total — consider next steps',view:'money',tab:'who-owes',badge:'Overdue',badgeCls:'pill-amber'},
    {id:'ai-3',icon:'&#128203;',bg:'var(--mist-50)',title:'Approve the Oct 3 meeting minutes',meta:'2 of 5 board members have signed off',view:'board',tab:'meetings',badge:'Action',badgeCls:'pill-mist'},
    {id:'ai-4',icon:'&#128221;',bg:'var(--sage-50)',title:'Renew D&O insurance — 14 days left',meta:'Policy expires Oct 31',view:'board',tab:'checklist',badge:'Expiring',badgeCls:'pill-sage'},
    {id:'ai-5',icon:'&#128295;',bg:'var(--ink-50)',title:'Schedule overdue elevator inspection',meta:'Last inspected: March 2025',view:'cases',tab:'open',badge:'Overdue',badgeCls:'pill-red'}
  ],
  activity:[
    {dot:'var(--sage-500)',text:'Payment received from Unit 12B',time:'2 hours ago'},
    {dot:'var(--accent-500)',text:'Case #C-003 escalated to urgent',time:'5 hours ago'},
    {dot:'var(--mist-500)',text:'Board vote passed: Lobby renovation',time:'Yesterday'},
    {dot:'var(--amber-500)',text:'Maintenance request: Unit 8A leaky faucet',time:'Yesterday'}
  ],
  moneyKpis:[
    {lb:'Collection Rate',val:'94%',sm:'vs 96% target'},
    {lb:'Total Owed',val:'$8,420',sm:'7 units'},
    {lb:'Budget Used',val:'68%',sm:'$163K of $240K'},
    {lb:'Reserves',val:'$82,500',sm:'72% funded'},
    {lb:'Cash Balance',val:'$31,200',sm:'Operating'},
    {lb:'Pending Votes',val:'2',sm:'$18,900 to review'}
  ],
  delinquents:[
    {unit:'4A',name:'Robert Chen',owed:'$2,100',days:90,status:'Lien filed'},
    {unit:'11C',name:'Maria Santos',owed:'$1,050',days:65,status:'Notice sent'},
    {unit:'7B',name:'Tom Parker',owed:'$1,070',days:60,status:'Reminder sent'},
    {unit:'2D',name:'Lisa Wong',owed:'$525',days:35,status:'Current month'},
    {unit:'15A',name:'James Brown',owed:'$700',days:45,status:'Payment plan'},
    {unit:'9C',name:'Amy Lee',owed:'$525',days:30,status:'First notice'},
    {unit:'18B',name:'David Kim',owed:'$1,450',days:75,status:'Attorney review'}
  ],
  spendingItems:[
    {id:'sp-1',title:'Emergency Pipe Repair - Main Riser',amount:'$12,400',priority:'urgent',approve:2,deny:0,total:3,status:'pending',desc:'Replace corroded main water riser pipe in west wing. Multiple units reporting low pressure.',fundRec:'Operating Budget',fundAvail:'$28,400 available'},
    {id:'sp-2',title:'Lobby Security Camera Upgrade',amount:'$6,500',priority:'normal',approve:1,deny:0,total:3,status:'pending',desc:'Replace aging analog cameras with HD IP system. 8 cameras total.',fundRec:'Reserves',fundAvail:'$82,500 balance'},
    {id:'sp-3',title:'Lobby Renovation Phase 1',amount:'$34,000',priority:'normal',approve:3,deny:0,total:3,status:'approved',desc:'New flooring, lighting, and furniture for main lobby.',lcSteps:['Voted','WO Issued','Invoiced','Paid','GL Posted'],lcCurrent:1},
    {id:'sp-4',title:'Pool Heater Replacement',amount:'$4,800',priority:'normal',approve:3,deny:0,total:3,status:'approved',desc:'Replace failing pool heater before winter.',lcSteps:['Voted','WO Issued','Invoiced','Paid','GL Posted'],lcCurrent:3}
  ],
  budget:[
    {cat:'Maintenance & Repairs',budget:48000,actual:38400,pct:80},
    {cat:'Utilities',budget:36000,actual:27000,pct:75},
    {cat:'Insurance',budget:24000,actual:24000,pct:100},
    {cat:'Management Fees',budget:42000,actual:28000,pct:67},
    {cat:'Landscaping',budget:18000,actual:14400,pct:80},
    {cat:'Legal & Professional',budget:12000,actual:4800,pct:40},
    {cat:'Administrative',budget:8000,actual:5200,pct:65},
    {cat:'Reserve Contribution',budget:52000,actual:34700,pct:67}
  ],
  reserves:[
    {item:'Roof Replacement',target:120000,funded:86400,pct:72,nextDue:'2031'},
    {item:'Elevator Modernization',target:95000,funded:52250,pct:55,nextDue:'2029'},
    {item:'Parking Lot Resurface',target:45000,funded:40500,pct:90,nextDue:'2027'},
    {item:'Plumbing System',target:80000,funded:32000,pct:40,nextDue:'2033'},
    {item:'HVAC Replacement',target:65000,funded:48750,pct:75,nextDue:'2030'}
  ],
  cases:[
    {id:'C-001',title:'Unit 4A - Delinquent Assessment (90 days)',group:'Money',priority:'high',status:'In Progress',step:3,totalSteps:6,approach:'Pre-Legal',assignee:'Jane Smith'},
    {id:'C-002',title:'Elevator Annual Inspection Overdue',group:'Building',priority:'urgent',status:'In Progress',step:2,totalSteps:5,approach:'Pre-Legal',assignee:'Mike Torres'},
    {id:'C-003',title:'Unit 11C - Noise Complaints (3rd occurrence)',group:'People',priority:'medium',status:'In Progress',step:2,totalSteps:4,approach:'Pre-Legal',assignee:'Jane Smith'},
    {id:'C-004',title:'Parking Violation - Unauthorized Vehicle',group:'People',priority:'low',status:'Open',step:1,totalSteps:3,approach:'Pre-Legal',assignee:'Board'},
    {id:'C-005',title:'Reserve Study Update Required',group:'Board',priority:'medium',status:'In Progress',step:1,totalSteps:4,approach:'Pre-Legal',assignee:'Jane Smith'}
  ],
  caseDetail:{
    id:'C-001',title:'Unit 4A - Delinquent Assessment (90 days)',priority:'high',approach:'Pre-Legal',status:'In Progress',
    phases:[
      {name:'Initial Notice',steps:[
        {id:'cs-1',label:'Send friendly reminder (15 days)',done:true,desc:'Email + letter sent on July 15'},
        {id:'cs-2',label:'Follow-up phone call',done:true,desc:'Called Aug 1 - no answer, left voicemail'}
      ]},
      {name:'Formal Notice',steps:[
        {id:'cs-3',label:'Send formal demand letter',done:true,desc:'Certified mail sent Aug 15'},
        {id:'cs-4',label:'Document delivery confirmation',done:false,desc:'Awaiting return receipt'}
      ]},
      {name:'Board Review',steps:[
        {id:'cs-5',label:'Present to board for lien decision',done:false,desc:'Scheduled for next board meeting'},
        {id:'cs-6',label:'Vote on collection action',done:false,desc:'Requires majority vote'}
      ]}
    ]
  },
  requests:[
    {id:'R-001',from:'Unit 8A - Sarah Connor',subject:'Leaky kitchen faucet',date:'Oct 14',status:'New'},
    {id:'R-002',from:'Unit 3B - Mike Johnson',subject:'Hallway light out on 3rd floor',date:'Oct 12',status:'New'},
    {id:'R-003',from:'Unit 16D - Priya Patel',subject:'Package stolen from lobby',date:'Oct 10',status:'Reviewed'}
  ],
  wizardGroups:[
    {id:'money',label:'Money Issues',icon:'&#128176;',desc:'Delinquencies, payment disputes, special assessments',cats:['Delinquent Assessment','Payment Dispute','Special Assessment','Fee Dispute']},
    {id:'building',label:'Building Issues',icon:'&#127970;',desc:'Maintenance, repairs, inspections, safety',cats:['Maintenance Request','Inspection Overdue','Safety Hazard','Common Area Damage']},
    {id:'people',label:'People Issues',icon:'&#128101;',desc:'Violations, noise, disputes, unauthorized activity',cats:['Noise Complaint','Rule Violation','Neighbor Dispute','Unauthorized Occupant']},
    {id:'board',label:'Board Issues',icon:'&#128203;',desc:'Governance, compliance, insurance, legal',cats:['Compliance Gap','Insurance Issue','Vendor Dispute','Governance Question']}
  ],
  boardKpis:[
    {lb:'Compliance',val:'B+',sm:'2 items overdue'},
    {lb:'Alerts',val:'3',sm:'1 critical'},
    {lb:'Next Meeting',val:'Oct 24',sm:'Board meeting'},
    {lb:'Checklist',val:'78%',sm:'14 of 18 done'}
  ],
  fiduciaryAlerts:[
    {type:'critical',title:'D&O Insurance expires in 14 days — renew now',action:'Review policy',actionView:'building',actionTab:'documents'},
    {type:'warning',title:'Reserve study is over 3 years old',action:'Schedule update',actionView:'cases',actionTab:'open'},
    {type:'info',title:'Oct 3 meeting minutes still need approval',action:'Review minutes',actionView:'board',actionTab:'meetings'}
  ],
  duties:[
    {duty:'Care',desc:'Act with reasonable care and good judgment',items:['Review financials monthly','Attend board meetings','Read all materials before voting'],done:2,total:3},
    {duty:'Loyalty',desc:'Put the association\'s interests first',items:['Disclose conflicts of interest','Avoid self-dealing transactions','Maintain confidentiality'],done:3,total:3},
    {duty:'Obedience',desc:'Follow governing documents and law',items:['Follow bylaws and CC&Rs','Comply with state HOA statutes','Enforce rules uniformly'],done:2,total:3}
  ],
  checklist:[
    {id:'comp-1',title:'Annual Budget Adoption',status:'done',category:'Financial',why:'State law requires boards to adopt an annual budget and distribute it to owners.',ifNot:'Owners may challenge assessments. Board members may face personal liability.',steps:['Draft budget with management','Present to board for review','Hold owner comment period (14 days)','Board vote to adopt','Distribute to all owners within 30 days'],citation:'ORS 94.645'},
    {id:'comp-2',title:'Reserve Study Update',status:'overdue',category:'Financial',why:'Reserve studies ensure the association can fund major repairs without special assessments.',ifNot:'Underfunded reserves lead to special assessments, deferred maintenance, and declining property values.',steps:['Hire qualified reserve analyst','Conduct on-site inspection','Review 30-year funding plan','Present findings to board','Update funding schedule'],citation:'ORS 94.595'},
    {id:'comp-3',title:'D&O Insurance Renewal',status:'overdue',category:'Insurance',why:'Directors & Officers insurance protects board members from personal liability for good-faith decisions.',ifNot:'Board members are personally exposed to lawsuits. May deter qualified candidates from serving.',steps:['Request renewal quotes (60 days before expiry)','Compare coverage limits and exclusions','Board vote to approve policy','Execute renewal','Distribute certificate to board members'],citation:'ORS 94.670'},
    {id:'comp-4',title:'Annual Meeting & Elections',status:'upcoming',category:'Governance',why:'Annual meetings are required for owner participation and board elections.',ifNot:'Board actions may be challenged as invalid. Quorum issues can prevent governance.',steps:['Set date and send notice (10-50 days prior)','Prepare agenda and candidate nominations','Establish quorum','Conduct elections per bylaws','Record and distribute minutes within 30 days'],citation:'ORS 94.647'},
    {id:'comp-5',title:'Financial Audit / Review',status:'done',category:'Financial',why:'Independent financial review ensures accuracy and prevents fraud.',ifNot:'Financial irregularities may go undetected. Reduces owner trust and may violate governing documents.',steps:['Engage CPA firm','Provide financial records','Review draft report','Present findings to board','Distribute to owners'],citation:'ORS 94.670'}
  ],
  meetings:[
    {id:'m-1',title:'Board Meeting',date:'Oct 24',time:'7:00 PM',location:'Community Room',status:'Upcoming',agenda:true},
    {id:'m-2',title:'Annual Meeting',date:'Nov 15',time:'6:30 PM',location:'Community Room',status:'Scheduled',agenda:false},
    {id:'m-3',title:'Board Meeting',date:'Oct 3',time:'7:00 PM',location:'Community Room',status:'Minutes Pending',agenda:true}
  ],
  votes:[
    {id:'v-1',title:'Approve lobby renovation budget ($34,000)',type:'Spending',yes:3,no:0,abstain:0,status:'Passed'},
    {id:'v-2',title:'Adopt 2027 annual budget',type:'Budget',yes:0,no:0,abstain:0,status:'Pending',deadline:'Nov 15'},
    {id:'v-3',title:'Amend pet policy - allow 2 pets per unit',type:'Rule Change',yes:14,no:8,abstain:2,status:'Open',deadline:'Oct 31'}
  ],
  templateCats:['Violation','Collection','Notice','Welcome','Maintenance','General'],
  templates:{
    Violation:['First Warning','Second Warning','Fine Notice','Hearing Notice'],
    Collection:['Friendly Reminder','Formal Demand','Pre-Lien Notice','Payment Plan Offer'],
    Notice:['Annual Meeting','Special Meeting','Rule Change','Assessment Increase'],
    Welcome:['New Owner Welcome','Move-In Packet','Key & Access Info'],
    Maintenance:['Scheduled Work','Emergency Notice','Completion Update'],
    General:['Board Update','Community Newsletter','Survey/Poll','Event Announcement']
  },
  boardMembers:[
    {name:'Jane Smith',role:'President',email:'jane@email.com',term:'2024-2026'},
    {name:'Mike Torres',role:'Vice President',email:'mike@email.com',term:'2024-2026'},
    {name:'Sarah Chen',role:'Treasurer',email:'sarah@email.com',term:'2025-2027'},
    {name:'David Park',role:'Secretary',email:'david@email.com',term:'2025-2027'},
    {name:'Linda Johnson',role:'Member at Large',email:'linda@email.com',term:'2024-2026'}
  ],
  units:[
    {num:'1A',owner:'John Adams',fee:'$525',status:'Current'},{num:'1B',owner:'Beth Clark',fee:'$525',status:'Current'},
    {num:'2A',owner:'Chris Davis',fee:'$525',status:'Current'},{num:'2B',owner:'Diana Evans',fee:'$575',status:'Current'},
    {num:'2D',owner:'Lisa Wong',fee:'$525',status:'Past Due'},{num:'3A',owner:'Frank Green',fee:'$575',status:'Current'},
    {num:'3B',owner:'Mike Johnson',fee:'$525',status:'Current'},{num:'4A',owner:'Robert Chen',fee:'$525',status:'Delinquent'},
    {num:'4B',owner:'Helen Irving',fee:'$575',status:'Current'},{num:'7B',owner:'Tom Parker',fee:'$525',status:'Past Due'},
    {num:'8A',owner:'Sarah Connor',fee:'$575',status:'Current'},{num:'9C',owner:'Amy Lee',fee:'$525',status:'Past Due'},
    {num:'11C',owner:'Maria Santos',fee:'$525',status:'Past Due'},{num:'12B',owner:'Kevin Nash',fee:'$575',status:'Current'},
    {num:'15A',owner:'James Brown',fee:'$525',status:'Payment Plan'},{num:'16D',owner:'Priya Patel',fee:'$575',status:'Current'},
    {num:'18B',owner:'David Kim',fee:'$525',status:'Delinquent'},
    {num:'19A',owner:'Rachel Moore',fee:'$575',status:'Current'},{num:'20B',owner:'Steve Wilson',fee:'$525',status:'Current'},
    {num:'21A',owner:'Nancy Taylor',fee:'$575',status:'Current'},{num:'22B',owner:'Paul White',fee:'$525',status:'Current'},
    {num:'23A',owner:'Karen Harris',fee:'$575',status:'Current'},{num:'24B',owner:'Mark Lee',fee:'$525',status:'Current'},
    {num:'24C',owner:'Julia Martin',fee:'$575',status:'Current'}
  ],
  /* ELECTIONS */
  elections:[
    {id:'E-001',title:'2027 Board of Directors Election',type:'board_election',status:'open',description:'Annual election for 3 open board seats.',scheduledClose:'Nov 15, 2026',quorumReq:51,participation:38,
      ballotItems:[
        {id:'bi-1',title:'Seat 1 - President',type:'multi_candidate',candidates:['Jane Smith','Alan Cooper','No Preference'],votes:[14,8,2],threshold:null},
        {id:'bi-2',title:'Seat 2 - Treasurer',type:'multi_candidate',candidates:['Sarah Chen','Reappoint (Yes/No)'],votes:[18,6],threshold:null},
        {id:'bi-3',title:'Seat 3 - Member at Large',type:'multi_candidate',candidates:['Linda Johnson','Tom Baker'],votes:[12,12],threshold:null}
      ],
      complianceChecks:[
        {label:'Notice sent 10+ days before',met:true},{label:'Quorum established (51%)',met:false,detail:'38% so far'},
        {label:'Secret ballot used',met:true},{label:'Inspector of elections appointed',met:true}
      ]
    },
    {id:'E-002',title:'2027 Budget Approval',type:'budget_approval',status:'draft',description:'Annual budget ratification vote.',scheduledClose:'Nov 15, 2026',quorumReq:51,participation:0,
      ballotItems:[{id:'bi-4',title:'Approve 2027 Annual Budget ($288,000)',type:'yes_no',candidates:['Yes','No'],votes:[0,0],threshold:51}],
      complianceChecks:[{label:'Budget distributed 30+ days before vote',met:true},{label:'Quorum established',met:false}]
    },
    {id:'E-003',title:'Special Assessment - Plumbing Riser',type:'special_assessment',status:'closed',description:'Vote on $48,000 special assessment for plumbing riser replacement.',scheduledClose:'Sep 30, 2026',quorumReq:67,participation:75,
      ballotItems:[{id:'bi-5',title:'Approve $2,000/unit special assessment',type:'yes_no',candidates:['Yes','No'],votes:[16,8],threshold:67}],
      complianceChecks:[{label:'67% threshold met',met:false,detail:'67% needed, 67% achieved - borderline'},{label:'Notice sent 30+ days before',met:true}]
    }
  ],
  /* MEETING DETAILS */
  meetingDetails:{
    'm-1':{agenda:['Call to Order','Approve Oct 3 Minutes','Financial Report','Insurance Renewal Discussion','Open Forum','Adjournment'],
      attendees:{board:['Jane Smith','Mike Torres','Sarah Chen','David Park'],owners:['Unit 8A - Sarah Connor','Unit 12B - Kevin Nash'],guests:[]},
      minutes:'',minutesApprovals:[],votes:[],linkedCaseIds:['C-002']},
    'm-3':{agenda:['Call to Order','Approve Sep Minutes','Lobby Renovation Vote','Reserve Study Discussion','Owner Comments','Adjournment'],
      attendees:{board:['Jane Smith','Mike Torres','Sarah Chen','David Park','Linda Johnson'],owners:['Unit 3B - Mike Johnson'],guests:['Alex Rivera - ProManage']},
      minutes:'Meeting called to order at 7:02 PM. September minutes approved unanimously. Lobby renovation discussed; motion to approve $34,000 budget passed 3-0. Reserve study update scheduled for Q1 2027.',
      minutesApprovals:[{member:'Jane Smith',approved:true},{member:'Mike Torres',approved:true},{member:'Sarah Chen',approved:false},{member:'David Park',approved:false},{member:'Linda Johnson',approved:false}],
      votes:[{motion:'Approve lobby renovation budget of $34,000',yes:3,no:0,abstain:0,result:'Passed'}],
      linkedCaseIds:[]}
  },
  /* CHART OF ACCOUNTS */
  chartOfAccounts:[
    {num:'1000',name:'Operating Cash',type:'Asset',parent:null,balance:31200},
    {num:'1100',name:'Reserve Cash',type:'Asset',parent:null,balance:82500},
    {num:'1200',name:'Accounts Receivable',type:'Asset',parent:null,balance:8420},
    {num:'2000',name:'Accounts Payable',type:'Liability',parent:null,balance:3200},
    {num:'2100',name:'Prepaid Assessments',type:'Liability',parent:null,balance:1575},
    {num:'3000',name:'Fund Balance',type:'Equity',parent:null,balance:117345},
    {num:'4000',name:'Assessment Income',type:'Income',parent:null,balance:151200},
    {num:'4100',name:'Late Fee Income',type:'Income',parent:null,balance:2400},
    {num:'4200',name:'Interest Income',type:'Income',parent:null,balance:680},
    {num:'5000',name:'Maintenance & Repairs',type:'Expense',parent:null,balance:38400},
    {num:'5100',name:'Utilities',type:'Expense',parent:null,balance:27000},
    {num:'5200',name:'Insurance',type:'Expense',parent:null,balance:24000},
    {num:'5300',name:'Management Fees',type:'Expense',parent:null,balance:28000},
    {num:'5400',name:'Landscaping',type:'Expense',parent:null,balance:14400},
    {num:'5500',name:'Legal & Professional',type:'Expense',parent:null,balance:4800},
    {num:'5600',name:'Administrative',type:'Expense',parent:null,balance:5200}
  ],
  /* GL ENTRIES (double-entry) */
  glEntries:[
    {date:'Oct 15',memo:'Assessment - Unit 12B',debit:'1000',credit:'4000',amount:525,source:'Auto-post'},
    {date:'Oct 14',memo:'Landscaping Service - GreenCo',debit:'5400',credit:'1000',amount:1200,source:'WO-003'},
    {date:'Oct 12',memo:'Water Utility Payment',debit:'5100',credit:'1000',amount:2340,source:'Auto-pay'},
    {date:'Oct 10',memo:'Assessment - Unit 19A',debit:'1000',credit:'4000',amount:575,source:'Auto-post'},
    {date:'Oct 8',memo:'Insurance Premium',debit:'5200',credit:'1000',amount:2000,source:'Auto-pay'},
    {date:'Oct 5',memo:'Management Fee - ProManage',debit:'5300',credit:'1000',amount:3500,source:'Invoice'},
    {date:'Oct 3',memo:'Reserve Transfer',debit:'1100',credit:'1000',amount:4333,source:'Scheduled'},
    {date:'Oct 1',memo:'Assessments Received (18 units)',debit:'1000',credit:'4000',amount:9900,source:'Auto-post'}
  ],
  /* WORK ORDERS */
  workOrders:[
    {id:'WO-001',title:'Lobby Renovation Phase 1',vendor:'BuildRight Construction',amount:34000,status:'invoiced',glAccount:'5000',caseId:null,
      lifecycle:['Draft','Approved','Invoiced','Paid','GL Posted'],currentStep:2,createdDate:'Sep 20',description:'New flooring, lighting, and furniture for main lobby.'},
    {id:'WO-002',title:'Pool Heater Replacement',vendor:'AquaTemp Services',amount:4800,status:'paid',glAccount:'5000',caseId:null,
      lifecycle:['Draft','Approved','Invoiced','Paid','GL Posted'],currentStep:3,createdDate:'Sep 5',description:'Replace failing pool heater before winter.'},
    {id:'WO-003',title:'Monthly Landscaping - October',vendor:'GreenCo Landscaping',amount:1200,status:'gl_posted',glAccount:'5400',caseId:null,
      lifecycle:['Draft','Approved','Invoiced','Paid','GL Posted'],currentStep:4,createdDate:'Oct 1',description:'Regular monthly landscaping service.'},
    {id:'WO-004',title:'Elevator Inspection & Repair',vendor:'Cascade Elevators',amount:2800,status:'draft',glAccount:'5000',caseId:'C-002',
      lifecycle:['Draft','Approved','Invoiced','Paid','GL Posted'],currentStep:0,createdDate:'Oct 16',description:'Annual inspection + repair hydraulic leak.'}
  ],
  /* UNIT INVOICES */
  unitInvoices:[
    {id:'INV-001',unit:'4A',type:'late_fee',amount:75,description:'Late fee - 90 day delinquency',status:'sent',date:'Oct 1'},
    {id:'INV-002',unit:'11C',type:'late_fee',amount:50,description:'Late fee - 60+ day delinquency',status:'sent',date:'Oct 1'},
    {id:'INV-003',unit:'All',type:'monthly_assessment',amount:525,description:'November 2026 Monthly Assessment',status:'draft',date:'Oct 15'},
    {id:'INV-004',unit:'2B',type:'amenity_fee',amount:150,description:'Reserved parking spot - Q4 2026',status:'paid',date:'Sep 15'}
  ],
  /* UNIT DETAIL (enriched for 4A) */
  unitDetails:{
    '4A':{owner:'Robert Chen',email:'robert@email.com',phone:'(503) 555-0142',
      balance:2100,monthlyFee:525,lastPayment:{date:'Jul 15',amount:525},
      payments:[{date:'Jul 15',amount:525,method:'ACH'},{date:'Jun 12',amount:525,method:'Check'},{date:'May 1',amount:525,method:'ACH'},{date:'Apr 3',amount:525,method:'ACH'}],
      lateFees:[{date:'Oct 1',amount:75,reason:'90-day delinquency'},{date:'Sep 1',amount:50,reason:'60-day delinquency'}],
      specialAssessments:[]
    }
  },
  /* BUILDING ASSETS */
  assets:[
    {id:'A-001',name:'Main Elevator (Otis)',category:'Mechanical',condition:'Fair',location:'Central shaft',installed:'2002',originalCost:85000,usefulLife:25,remainingLife:1,replacementCost:95000,annualMaint:3200,lastAssessed:'Mar 2026',
      maintenance:[{task:'Monthly inspection',frequency:'Monthly',nextDue:'Nov 1',vendor:'Cascade Elevators',status:'On Schedule'},{task:'Hydraulic fluid change',frequency:'Annual',nextDue:'Mar 2027',vendor:'Cascade Elevators',status:'On Schedule'}]},
    {id:'A-002',name:'Pool & Hot Tub System',category:'Amenity',condition:'Good',location:'Rooftop deck',installed:'2010',originalCost:45000,usefulLife:20,remainingLife:4,replacementCost:55000,annualMaint:4800,lastAssessed:'Jun 2026',
      maintenance:[{task:'Chemical balance check',frequency:'Weekly',nextDue:'Oct 21',vendor:'AquaTemp',status:'On Schedule'},{task:'Filter replacement',frequency:'Quarterly',nextDue:'Jan 2027',vendor:'AquaTemp',status:'On Schedule'}]},
    {id:'A-003',name:'HVAC Central Unit',category:'Mechanical',condition:'Good',location:'Mechanical room',installed:'2012',originalCost:120000,usefulLife:20,remainingLife:6,replacementCost:145000,annualMaint:5500,lastAssessed:'Apr 2026',
      maintenance:[{task:'Filter change',frequency:'Quarterly',nextDue:'Jan 2027',vendor:'Pacific Air',status:'On Schedule'}]},
    {id:'A-004',name:'Fire Alarm System',category:'Safety',condition:'Excellent',location:'Building-wide',installed:'2020',originalCost:32000,usefulLife:15,remainingLife:9,replacementCost:38000,annualMaint:1200,lastAssessed:'Aug 2026',
      maintenance:[{task:'Annual certification',frequency:'Annual',nextDue:'Aug 2027',vendor:'FireSafe Inc',status:'On Schedule'}]},
    {id:'A-005',name:'Security Camera System',category:'Technology',condition:'Poor',location:'Lobby, parking, entrances',installed:'2015',originalCost:12000,usefulLife:7,remainingLife:0,replacementCost:18000,annualMaint:800,lastAssessed:'Oct 2026',
      maintenance:[]},
    {id:'A-006',name:'Parking Lot Surface',category:'Common Area',condition:'Good',location:'Underground garage',installed:'2018',originalCost:42000,usefulLife:12,remainingLife:4,replacementCost:48000,annualMaint:1500,lastAssessed:'May 2026',
      maintenance:[{task:'Line restriping',frequency:'Biennial',nextDue:'2028',vendor:'PavePro',status:'On Schedule'}]},
    {id:'A-007',name:'Landscaping & Irrigation',category:'Landscaping',condition:'Good',location:'Grounds',installed:'2016',originalCost:25000,usefulLife:10,remainingLife:0,replacementCost:30000,annualMaint:18000,lastAssessed:'Sep 2026',
      maintenance:[{task:'Winterization',frequency:'Annual',nextDue:'Nov 2026',vendor:'GreenCo',status:'Upcoming'}]}
  ],
  /* INSURANCE POLICIES */
  insurance:[
    {id:'INS-001',type:'D&O',carrier:'Hartford Financial',policyNum:'HF-2026-44821',coverage:2000000,premium:4800,expiry:'Oct 31, 2026',daysLeft:14},
    {id:'INS-002',type:'General Liability',carrier:'State Farm',policyNum:'SF-2026-91003',coverage:5000000,premium:12000,expiry:'Aug 15, 2027',daysLeft:302},
    {id:'INS-003',type:'Property',carrier:'Zurich',policyNum:'ZU-2026-55192',coverage:8000000,premium:18000,expiry:'Jun 1, 2027',daysLeft:227},
    {id:'INS-004',type:'Flood',carrier:'NFIP',policyNum:'NF-2026-72001',coverage:500000,premium:3600,expiry:'Mar 1, 2027',daysLeft:135},
    {id:'INS-005',type:'Workers Comp',carrier:'Liberty Mutual',policyNum:'LM-2026-33410',coverage:1000000,premium:2400,expiry:'Dec 31, 2026',daysLeft:75}
  ],
  /* REGULATORY FILINGS */
  filings:[
    {id:'F-001',name:'Annual Report to State',category:'Corporate',dueDate:'Jan 31, 2027',status:'pending',responsible:'Secretary'},
    {id:'F-002',name:'Tax Return (Form 1120-H)',category:'Tax',dueDate:'Mar 15, 2027',status:'pending',responsible:'Treasurer'},
    {id:'F-003',name:'Reserve Study Update',category:'Financial',dueDate:'Dec 31, 2026',status:'overdue',responsible:'Board'},
    {id:'F-004',name:'Insurance Certificate Filing',category:'Insurance',dueDate:'Nov 15, 2026',status:'pending',responsible:'President'},
    {id:'F-005',name:'Budget Distribution to Owners',category:'Financial',dueDate:'Dec 1, 2026',status:'pending',responsible:'Treasurer'},
    {id:'F-006',name:'Meeting Minutes Filing',category:'Governance',dueDate:'Nov 3, 2026',status:'pending',responsible:'Secretary'}
  ],
  /* ENRICHED CASE CATEGORIES */
  caseCategories:[
    {id:'financial',label:'Financial',icon:'&#128176;',desc:'Delinquencies, payment disputes, special assessments, fee issues',
      situations:['Delinquent Assessment','Payment Dispute','Special Assessment Dispute','Fee Dispute','Unauthorized Charge']},
    {id:'maintenance',label:'Maintenance',icon:'&#128295;',desc:'Repairs, inspections, equipment failures, common area issues',
      situations:['Repair Request','Inspection Overdue','Equipment Failure','Common Area Damage','Water Damage']},
    {id:'governance',label:'Governance',icon:'&#128203;',desc:'Compliance, elections, bylaws, meeting issues',
      situations:['Compliance Gap','Election Dispute','Bylaw Violation','Meeting Procedure Issue']},
    {id:'communications',label:'Communications',icon:'&#128172;',desc:'Notice failures, disclosure issues, record requests',
      situations:['Notice Failure','Disclosure Issue','Records Request','Complaint Response']},
    {id:'collections',label:'Collections',icon:'&#9878;',desc:'Liens, attorney referral, payment plans, foreclosure',
      situations:['Pre-Lien Notice','Lien Filing','Attorney Referral','Payment Plan Negotiation','Foreclosure Consideration']},
    {id:'admin',label:'Administrative',icon:'&#128196;',desc:'Insurance, vendor disputes, key management, move-in/out',
      situations:['Insurance Claim','Vendor Dispute','Key/Access Issue','Move-In/Out Processing','Parking Assignment']}
  ],
  /* CASE APPROACHES */
  caseApproaches:[
    {id:'pre-legal',label:'Pre-Legal',desc:'Board-managed resolution using notices, meetings, and internal processes. Most common approach.'},
    {id:'self-help',label:'Self-Help',desc:'Direct action within board authority (e.g., restrict access, suspend privileges). Use with caution.'},
    {id:'legal',label:'Legal',desc:'Attorney-assisted resolution. For complex disputes, liens, or when pre-legal approaches fail.'}
  ],
  /* FEE SCHEDULE */
  feeSchedule:{baseFee:525,lateFeeAmount:50,graceDays:15,lateFeePct:10,specialAssessments:[]}
};

/* ===== STATE ===== */
const S={
  role:'board', // 'board' | 'pm' | 'resident'
  view:'today',
  tabs:{money:'overview',cases:'open',board:'duties',building:'overview'},
  expanded:new Set(),
  checked:new Set(['cs-1','cs-2','cs-3']),
  checkedSteps:new Set(),
  wizard:null, // null | {step:1, group:null, situation:null, approach:null, form:{}}
  caseDetail:null, // null | caseId
  unitDetail:null, // null | unitNum
  ledgerSub:'transactions', // transactions|coa
  meetingDetail:null, // null | meeting id
  electionDetail:null, // null | election id
  assetDetail:null, // null | asset id
  spendingVotes:{}, // id -> 'approve'|'deny'
  spendingSub:'votes', // votes|orders|invoices|history
  commsSub:'send', // send|templates|announcements|history
  commsChannels:new Set(['announce','email']),
  commsScope:'community',
  commsPriority:'normal',
  templateCat:'Violation',
  mailMethod:'first-class',
  caseFilter:'all',
  clFilter:'all',
  menuOpen:false
};

/* ===== HELPERS ===== */
const $=id=>document.getElementById(id);
const H=(tag,cls,html)=>`<${tag} class="${cls||''}">${html||''}</${tag}>`;

/* ===== DELIGHT UTILITIES ===== */
function fireConfetti(targetEl){
  const rect=targetEl?targetEl.getBoundingClientRect():{left:window.innerWidth/2,top:window.innerHeight/2};
  const colors=['#D62839','#A5F3FC','#4a7f4a','#f59e0b','#3b8dba','#e53e3e','#155E75'];
  const count=35;
  for(let i=0;i<count;i++){
    const p=document.createElement('div');
    p.className='confetti-particle';
    p.style.left=rect.left+'px';
    p.style.top=rect.top+'px';
    p.style.background=colors[Math.floor(Math.random()*colors.length)];
    p.style.width=(4+Math.random()*6)+'px';
    p.style.height=(4+Math.random()*6)+'px';
    p.style.borderRadius=Math.random()>0.5?'50%':'2px';
    const angle=Math.random()*Math.PI*2;
    const velocity=80+Math.random()*120;
    const dx=Math.cos(angle)*velocity;
    const dy=Math.sin(angle)*velocity-60;
    p.style.transition='all .8s cubic-bezier(.25,.46,.45,.94)';
    document.body.appendChild(p);
    requestAnimationFrame(()=>{
      p.style.transform=`translate(${dx}px,${dy}px) rotate(${Math.random()*360}deg)`;
      p.style.opacity='0';
    });
    setTimeout(()=>p.remove(),900);
  }
}
function countUp(el,target,duration=1200){
  if(!el)return;
  const isPercent=typeof target==='string'&&target.includes('%');
  const isCurrency=typeof target==='string'&&target.includes('$');
  let num=parseFloat(String(target).replace(/[$,%,]/g,''));
  if(isNaN(num))return;
  const start=performance.now();
  const fmt=v=>{
    if(isCurrency)return '$'+v.toLocaleString(undefined,{maximumFractionDigits:0});
    if(isPercent)return Math.round(v)+'%';
    return v.toLocaleString(undefined,{maximumFractionDigits:0});
  };
  el.textContent=fmt(0);
  function tick(now){
    const elapsed=now-start;
    const progress=Math.min(elapsed/duration,1);
    const ease=1-Math.pow(1-progress,3);
    el.textContent=fmt(num*ease);
    if(progress<1)requestAnimationFrame(tick);
    else el.textContent=fmt(num);
  }
  requestAnimationFrame(tick);
}
function renderDonut(segments,size=120){
  const total=segments.reduce((s,seg)=>s+seg.value,0);
  if(!total)return '';
  let cumAngle=0;
  const gradParts=segments.map(seg=>{
    const startDeg=cumAngle;
    cumAngle+=(seg.value/total)*360;
    return `${seg.color} ${startDeg}deg ${cumAngle}deg`;
  });
  const r=size/2;
  return `<div class="donut-chart" style="width:${size}px;height:${size}px">
    <div style="width:100%;height:100%;border-radius:50%;background:conic-gradient(${gradParts.join(',')})"></div>
    <div style="position:absolute;width:${size*0.6}px;height:${size*0.6}px;border-radius:50%;background:#fff"></div>
    <div class="donut-center"><div style="font-weight:700;font-size:${size>100?'1rem':'.8rem'}">${segments[0]?segments[0].label:''}</div></div>
  </div>`;
}
function renderRadial(percent,size=80,color='var(--sage-500)',label){
  const r=(size-8)/2;
  const circ=2*Math.PI*r;
  const dash=circ-(percent/100)*circ;
  return `<div class="radial-progress" style="width:${size}px;height:${size}px">
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <circle class="radial-track" cx="${size/2}" cy="${size/2}" r="${r}"/>
      <circle class="radial-fill" cx="${size/2}" cy="${size/2}" r="${r}" stroke="${color}" style="stroke-dasharray:${circ};stroke-dashoffset:${dash};--circ:${circ};--dash:${dash}"/>
    </svg>
    <div class="radial-center"><div style="font-weight:700;font-size:${size>60?'1rem':'.75rem'}">${label!==undefined?label:percent+'%'}</div></div>
  </div>`;
}
function renderSparkline(points,w=100,h=30,color='var(--sage-500)'){
  if(!points||!points.length)return '';
  const max=Math.max(...points);
  const min=Math.min(...points);
  const range=max-min||1;
  const step=w/(points.length-1);
  const pts=points.map((v,i)=>`${i*step},${h-((v-min)/range)*h*0.8-h*0.1}`).join(' ');
  return `<svg class="sparkline" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
function renderBarChart(items,maxH=120){
  const maxVal=Math.max(...items.map(i=>Math.max(i.value,i.value2||0)));
  if(!maxVal)return '';
  let h='<div class="bar-chart" style="height:'+maxH+'px;align-items:flex-end">';
  items.forEach(item=>{
    const h1=Math.max(4,(item.value/maxVal)*maxH*0.85);
    const color=item.color||'var(--sage-500)';
    h+=`<div class="bar-col"><div class="bar-val">${item.valLabel||''}</div><div class="bar" style="height:${h1}px;background:${color};--fill-w:100%"></div><div class="bar-label">${item.label||''}</div></div>`;
    if(item.value2!==undefined){
      const h2=Math.max(4,(item.value2/maxVal)*maxH*0.85);
      // handled via paired bars - skip for simplicity
    }
  });
  h+='</div>';
  return h;
}
function getTimeGreeting(){
  const h=new Date().getHours();
  if(h<12) return 'Good morning';
  if(h<17) return 'Good afternoon';
  return 'Good evening';
}
function postRenderEffects(){
  // Count-up animations for hero metrics
  document.querySelectorAll('[data-countup]').forEach(el=>{
    const target=el.dataset.countup;
    countUp(el,target,1200);
  });
  // Stagger-in re-trigger
  document.querySelectorAll('.stagger-in').forEach(container=>{
    Array.from(container.children).forEach((child,i)=>{
      child.style.animationDelay=(i*50)+'ms';
    });
  });
}

function render(){
  const app=$('app');
  const views={today:renderToday,money:renderMoney,cases:renderCases,board:renderBoard,building:renderBuilding};
  app.innerHTML=`<div class="fade-in">${(views[S.view]||renderToday)()}</div>`;
  updateNav();
  renderWizard();
  requestAnimationFrame(()=>postRenderEffects());
}
function updateNav(){
  document.querySelectorAll('.nav-link').forEach(l=>{l.classList.toggle('active',l.dataset.view===S.view)});
  document.querySelectorAll('.bnav-item').forEach(l=>{l.classList.toggle('active',l.dataset.view===S.view)});
  const rs=document.getElementById('roleSwitcher');
  if(rs)rs.value=S.role;
}
function navigate(view,tab){
  S.view=view;
  if(tab)S.tabs[view]=tab;
  S.caseDetail=null;
  S.unitDetail=null;
  S.meetingDetail=null;
  S.electionDetail=null;
  S.assetDetail=null;
  render();
  window.scrollTo(0,0);
}

/* ===== SHARED RENDERERS ===== */
function rHeader(title,sub,kpis){
  let k='';
  if(kpis)k=`<div class="kpi-grid">${kpis.map(x=>`<div class="kpi"><div class="lb">${x.lb}</div><div class="val">${x.val}</div><div class="sm">${x.sm}</div></div>`).join('')}</div>`;
  return `<div class="page-header"><h1>${title}</h1><div class="sub">${sub}</div>${k}</div>`;
}
function rTabs(view,tabs){
  const cur=S.tabs[view];
  return `<div class="tab-bar">${tabs.map(t=>`<div class="tab-btn${cur===t.id?' active':''}" data-action="tab" data-view="${view}" data-tab="${t.id}">${t.label}</div>`).join('')}</div>`;
}

/* ===== TODAY VIEW ===== */
function renderToday(){
  if(S.role==='resident')return renderTodayResident();
  if(S.role==='pm')return renderTodayPM();
  return renderTodayBoard();
}
function renderTodayBoard(){
  const greeting=getTimeGreeting();
  const doneCount=D.checklist.filter(c=>c.status==='done').length;
  const totalCount=D.checklist.length;
  const clPct=Math.round(doneCount/totalCount*100);
  const grade=clPct>=90?'A':clPct>=80?'B+':clPct>=70?'B':clPct>=60?'C':'D';
  const gradeColor=clPct>=80?'var(--sage-700)':clPct>=60?'var(--amber-700)':'var(--accent-700)';
  const gradeBg=clPct>=80?'var(--sage-50)':clPct>=60?'var(--amber-50)':'var(--accent-50)';
  const collectionRate=94;
  const reservePct=72;
  const urgentCases=D.cases.filter(c=>c.priority==='urgent').length;
  const overdueFilings=D.filings.filter(f=>f.status==='overdue').length;
  const newRequests=D.requests.filter(r=>r.status==='New').length;
  const expIns=D.insurance.filter(i=>i.daysLeft<=30);
  const pendingSpend=D.spendingItems.filter(s=>s.status==='pending').length;
  const nextMtg=D.meetings.find(m=>m.status==='Upcoming');
  const budgetTotal=D.budget.reduce((s,b)=>s+b.budget,0);
  const budgetActual=D.budget.reduce((s,b)=>s+b.actual,0);
  const budgetPct=Math.round(budgetActual/budgetTotal*100);

  // Build nudges
  const nudges=[];
  if(urgentCases) nudges.push({cls:'nudge-urgent',icon:'&#128680;',bg:'var(--accent-50)',title:`${urgentCases} urgent case${urgentCases>1?'s':''} need${urgentCases===1?'s':''} attention`,meta:'Tap to review open cases',view:'cases',tab:'open'});
  if(overdueFilings) nudges.push({cls:'nudge-urgent',icon:'&#128197;',bg:'var(--accent-50)',title:`${overdueFilings} filing${overdueFilings>1?'s are':' is'} overdue`,meta:'Review regulatory filings',view:'board',tab:'checklist'});
  if(newRequests) nudges.push({cls:'nudge-warn',icon:'&#128229;',bg:'var(--amber-50)',title:`${newRequests} new request${newRequests>1?'s':''} to review`,meta:'From residents this week',view:'cases',tab:'requests'});
  if(expIns.length) nudges.push({cls:'nudge-warn',icon:'&#128737;',bg:'var(--amber-50)',title:`Insurance expiring in ${expIns[0].daysLeft} days`,meta:`${expIns[0].type} — renew now`,view:'board',tab:'checklist'});
  if(pendingSpend) nudges.push({cls:'nudge-info',icon:'&#128176;',bg:'var(--mist-50)',title:`${pendingSpend} spending approval${pendingSpend>1?'s':''} pending`,meta:'Board vote needed',view:'money',tab:'spending'});
  if(!nudges.length) nudges.push({cls:'nudge-good',icon:'&#10024;',bg:'var(--sage-50)',title:'All caught up — nice work!',meta:'No urgent items right now',view:'today',tab:''});

  let html=`<div class="consumer-layout">`;

  // Hero — full width
  html+=`<div class="cl-full"><div class="hero">
    <div class="hero-greeting">${greeting}, ${D.user.name}</div>
    <div class="hero-num" data-countup="${grade}" style="color:${gradeColor};background:${gradeBg};display:inline-block;padding:8px 24px;border-radius:16px">${grade}</div>
    <div class="hero-sub ${clPct>=80?'good':clPct>=60?'warn':'bad'}">${D.building.name} is ${clPct>=80?'in great shape':clPct>=60?'doing okay':'needs attention'}</div>
  </div></div>`;

  // Primary column — nudges (max 3)
  html+=`<div class="cl-primary">
    <div class="section-head">Needs Attention</div>
    <div class="stagger-in">${nudges.slice(0,3).map(n=>`<div class="nudge ${n.cls}" data-action="nav" data-view="${n.view}" data-tab="${n.tab}">
      <div class="nudge-icon" style="background:${n.bg}">${n.icon}</div>
      <div class="nudge-body"><div class="nudge-title">${n.title}</div><div class="nudge-meta">${n.meta}</div></div>
      <div class="nudge-arrow">&rsaquo;</div>
    </div>`).join('')}</div>
    ${nextMtg?`<div class="nudge nudge-info" style="margin-top:8px" data-action="nav" data-view="board" data-tab="meetings">
      <div class="nudge-icon" style="background:var(--mist-50)">&#128197;</div>
      <div class="nudge-body"><div class="nudge-title">${nextMtg.title} — ${nextMtg.date}</div><div class="nudge-meta">${nextMtg.time} &middot; ${nextMtg.location}</div></div>
      <div class="nudge-arrow">&rsaquo;</div>
    </div>`:''}
  </div>`;

  // Secondary column — stats + feed
  html+=`<div class="cl-secondary">
    <div class="section-head">At a Glance</div>
    <div class="hscroll-row stagger-in">
      <div class="hscroll-card" data-action="nav" data-view="money" data-tab="who-owes">
        <div class="hsc-val" style="color:var(--sage-700)" data-countup="${collectionRate}%">${collectionRate}%</div>
        <div class="hsc-label">Collected</div>
      </div>
      <div class="hscroll-card" data-action="nav" data-view="money" data-tab="reserves">
        <div class="hsc-val" style="color:var(--amber-700)" data-countup="${reservePct}%">${reservePct}%</div>
        <div class="hsc-label">Reserves</div>
      </div>
      <div class="hscroll-card" data-action="nav" data-view="board" data-tab="checklist">
        <div class="hsc-val" style="color:${gradeColor}" data-countup="${clPct}%">${clPct}%</div>
        <div class="hsc-label">Compliance</div>
      </div>
      <div class="hscroll-card" data-action="nav" data-view="cases" data-tab="open">
        <div class="hsc-val" data-countup="${D.cases.length}">${D.cases.length}</div>
        <div class="hsc-label">Open Cases</div>
      </div>
      <div class="hscroll-card" data-action="nav" data-view="money" data-tab="budget">
        <div class="hsc-val" data-countup="${budgetPct}%">${budgetPct}%</div>
        <div class="hsc-label">Budget Used</div>
      </div>
    </div>
    <div class="section-head">Recent Activity</div>
    <div class="feed-card">
      ${D.activity.slice(0,3).map(a=>`<div class="feed-item">
        <div class="feed-dot" style="background:${a.dot.replace('500','50')};color:${a.dot}">&#9679;</div>
        <div class="feed-body"><div class="feed-title">${a.text}</div><div class="feed-meta">${a.time}</div></div>
      </div>`).join('')}
    </div>
  </div>`;

  html+=`</div>`;
  return html;
}
function renderTodayResident(){
  const greeting=getTimeGreeting();
  const ud=D.unitDetails['4A'];
  const hasBal=ud.balance>0;
  const balColor=hasBal?'var(--accent-700)':'var(--sage-700)';

  let html=`<div class="consumer-layout">`;

  // Hero + CTA — full width
  html+=`<div class="cl-full"><div class="hero">
    <div class="hero-greeting">${greeting}</div>
    <div class="hero-num" style="color:${balColor}" data-countup="$${ud.balance}">$${ud.balance.toLocaleString()}</div>
    <div class="hero-sub ${hasBal?'bad':'good'}">${hasBal?'Due by Nov 1':'You\'re all set'}</div>
  </div>
  ${hasBal?`<button class="cta-big cta-pay pulse" data-action="demo-pay" style="margin-top:12px">&#128179; Pay $${ud.balance.toLocaleString()}</button>`:`<div class="celebration"><div class="cel-emoji">&#127881;</div><div class="cel-title">You're all caught up!</div><div class="cel-sub">No balance due — enjoy your day</div></div>`}
  </div>`;

  // Primary — Quick actions + requests
  html+=`<div class="cl-primary">
    <div class="hscroll-row stagger-in">
      <div class="hscroll-card" data-action="demo-pay" style="${hasBal?'border-color:var(--accent-100);background:var(--accent-50)':''}">
        <div style="font-size:1.4rem;margin-bottom:4px">&#128179;</div>
        <div class="hsc-label">${hasBal?'Pay Now':'Make Payment'}</div>
      </div>
      <div class="hscroll-card" data-action="wizard-open">
        <div style="font-size:1.4rem;margin-bottom:4px">&#128221;</div>
        <div class="hsc-label">Submit Request</div>
      </div>
      <div class="hscroll-card" data-action="nav" data-view="building" data-tab="overview">
        <div style="font-size:1.4rem;margin-bottom:4px">&#127970;</div>
        <div class="hsc-label">Building Info</div>
      </div>
    </div>
    ${D.requests.length?`<div class="section-head">My Requests</div><div class="stagger-in">${D.requests.slice(0,2).map(r=>`<div class="nudge ${r.status==='New'?'nudge-warn':'nudge-info'}" data-action="nav" data-view="cases" data-tab="requests">
      <div class="nudge-icon" style="background:${r.status==='New'?'var(--amber-50)':'var(--ink-50)'}">&#128221;</div>
      <div class="nudge-body"><div class="nudge-title">${r.subject}</div><div class="nudge-meta">${r.from} &middot; ${r.date}</div></div>
      <div class="nudge-arrow">&rsaquo;</div>
    </div>`).join('')}</div>`:''}
    <div class="nudge nudge-info" data-action="nav" data-view="building" data-tab="comms">
      <div class="nudge-icon" style="background:var(--mist-50)">&#128227;</div>
      <div class="nudge-body"><div class="nudge-title">Pool Closing for Winter</div><div class="nudge-meta">Posted Oct 10 &middot; Tap for all announcements</div></div>
      <div class="nudge-arrow">&rsaquo;</div>
    </div>
  </div>`;

  // Secondary — Payment feed
  html+=`<div class="cl-secondary">
    <div class="section-head">Recent Payments</div>
    <div class="feed-card">
      ${ud.payments.slice(0,4).map(p=>`<div class="feed-item">
        <div class="feed-dot" style="background:var(--sage-50);color:var(--sage-700)">&#10003;</div>
        <div class="feed-body"><div class="feed-title">${p.date}</div><div class="feed-meta">${p.method}</div></div>
        <div class="feed-val" style="color:var(--sage-700)">$${p.amount}</div>
      </div>`).join('')}
    </div>
  </div>`;

  html+=`</div>`;
  return html;
}
function renderTodayPM(){
  const greeting=getTimeGreeting();
  const draftWOs=D.workOrders.filter(w=>w.status==='draft').length;
  const delinqTotal=D.delinquents.reduce((s,d)=>s+parseInt(d.owed.replace(/[$,]/g,'')),0);
  const collectionRate=94;
  const newReqs=D.requests.filter(r=>r.status==='New').length;
  const openWOs=D.workOrders.filter(w=>w.status!=='gl_posted').length;
  const urgentCases=D.cases.filter(c=>c.priority==='urgent').length;
  const overdueBalances=D.delinquents.filter(d=>d.days>=60).length;
  const expIns=D.insurance.filter(i=>i.daysLeft<=60);

  // Count total tasks
  const taskCount=draftWOs+newReqs+overdueBalances+(expIns.length?1:0)+(urgentCases?1:0);
  const prioritySummary=urgentCases?`${urgentCases} urgent`:'Nothing critical';

  const nudges=[];
  if(draftWOs) nudges.push({cls:'nudge-warn',icon:'&#128295;',bg:'var(--amber-50)',title:`${draftWOs} work order${draftWOs>1?'s':''} ready for review`,meta:'Approve or reject',view:'money',tab:'spending'});
  if(newReqs) nudges.push({cls:'nudge-info',icon:'&#128232;',bg:'var(--mist-50)',title:`${newReqs} new resident request${newReqs>1?'s':''}`,meta:'Convert to cases',view:'cases',tab:'requests'});
  if(overdueBalances) nudges.push({cls:'nudge-urgent',icon:'&#128176;',bg:'var(--accent-50)',title:`${overdueBalances} overdue balance${overdueBalances>1?'s':''} to follow up`,meta:'60+ days outstanding',view:'money',tab:'who-owes'});
  if(expIns.length) nudges.push({cls:'nudge-warn',icon:'&#128737;',bg:'var(--amber-50)',title:`${expIns[0].type} expires in ${expIns[0].daysLeft} days`,meta:'Review and renew',view:'building',tab:'insurance'});
  if(!nudges.length) nudges.push({cls:'nudge-good',icon:'&#10024;',bg:'var(--sage-50)',title:'All clear — nothing pressing!',meta:'Enjoy a smooth day',view:'today',tab:''});

  let html=`<div class="consumer-layout">`;

  // Hero — full width
  html+=`<div class="cl-full"><div class="hero">
    <div class="hero-greeting">${greeting}</div>
    <div class="hero-num" data-countup="${taskCount}">${taskCount}</div>
    <div class="hero-sub ${urgentCases?'warn':'good'}">thing${taskCount!==1?'s':''} need${taskCount===1?'s':''} your attention &middot; ${prioritySummary}</div>
  </div></div>`;

  // Primary — nudges (max 3)
  html+=`<div class="cl-primary">
    <div class="section-head">Priority Tasks</div>
    <div class="stagger-in">${nudges.slice(0,3).map(n=>`<div class="nudge ${n.cls}" data-action="nav" data-view="${n.view}" data-tab="${n.tab}">
      <div class="nudge-icon" style="background:${n.bg}">${n.icon}</div>
      <div class="nudge-body"><div class="nudge-title">${n.title}</div><div class="nudge-meta">${n.meta}</div></div>
      <div class="nudge-arrow">&rsaquo;</div>
    </div>`).join('')}</div>
  </div>`;

  // Secondary — stats + feed
  html+=`<div class="cl-secondary">
    <div class="section-head">Quick Stats</div>
    <div class="hscroll-row stagger-in">
      <div class="hscroll-card" data-action="nav" data-view="money" data-tab="spending">
        <div class="hsc-val" data-countup="${openWOs}">${openWOs}</div>
        <div class="hsc-label">Work Orders</div>
      </div>
      <div class="hscroll-card" data-action="nav" data-view="money" data-tab="who-owes">
        <div class="hsc-val" style="color:var(--accent-700)" data-countup="$${delinqTotal}">$${delinqTotal.toLocaleString()}</div>
        <div class="hsc-label">Outstanding</div>
      </div>
      <div class="hscroll-card" data-action="nav" data-view="cases" data-tab="open">
        <div class="hsc-val" data-countup="${D.cases.length}">${D.cases.length}</div>
        <div class="hsc-label">Open Cases</div>
      </div>
      <div class="hscroll-card" data-action="nav" data-view="money" data-tab="who-owes">
        <div class="hsc-val" style="color:var(--sage-700)" data-countup="${collectionRate}%">${collectionRate}%</div>
        <div class="hsc-label">Collected</div>
      </div>
    </div>
    <div class="section-head">Recent Activity</div>
    <div class="feed-card">
      ${D.activity.slice(0,3).map(a=>`<div class="feed-item">
        <div class="feed-dot" style="background:${a.dot.replace('500','50')};color:${a.dot}">&#9679;</div>
        <div class="feed-body"><div class="feed-title">${a.text}</div><div class="feed-meta">${a.time}</div></div>
      </div>`).join('')}
    </div>
  </div>`;

  html+=`</div>`;
  return html;
}

/* ===== MONEY VIEW ===== */
function renderMoney(){
  if(S.role==='resident')return renderMoneyResident();
  if(S.unitDetail)return renderUnitDetail();
  let html=rHeader('Money','Financial overview for '+D.building.name,D.moneyKpis);
  html+=rTabs('money',[{id:'overview',label:'Overview'},{id:'who-owes',label:'Who Owes'},{id:'spending',label:'Spending'},{id:'budget',label:'Budget'},{id:'reserves',label:'Reserves'},{id:'ledger',label:'Ledger'}]);
  html+=`<div class="content">${({overview:rMoneyOverview,['who-owes']:rWhoOwes,spending:rSpending,budget:rBudget,reserves:rReserves,ledger:rLedger}[S.tabs.money]||rMoneyOverview)()}</div>`;
  return html;
}
function renderMoneyResident(){
  const ud=D.unitDetails['4A'];
  const hasBal=ud.balance>0;
  const balColor=hasBal?'var(--accent-700)':'var(--sage-700)';
  let html=rHeader('My Finances','Unit 4A &middot; '+D.building.name,[
    {lb:'Monthly Fee',val:'$'+ud.monthlyFee,sm:'Due 1st of month'},
    {lb:'Last Payment',val:ud.lastPayment.date,sm:'$'+ud.lastPayment.amount}
  ]);
  let h=`<div class="consumer-layout">`;

  // Hero + CTA — full width
  h+=`<div class="cl-full"><div class="hero">
    <div class="hero-greeting">Current Balance</div>
    <div class="hero-num" style="color:${balColor}" data-countup="$${ud.balance}">$${ud.balance.toLocaleString()}</div>
    <div class="hero-sub ${hasBal?'bad':'good'}">${hasBal?'Your last payment was $'+ud.lastPayment.amount+' on '+ud.lastPayment.date:'You\'re all set — $0 due'}</div>
  </div>
  ${hasBal?`<button class="cta-big cta-pay pulse" data-action="demo-pay" style="margin-top:12px">&#128179; Pay $${ud.balance.toLocaleString()}</button>`:''}
  </div>`;

  // Primary — Payment History feed
  h+=`<div class="cl-primary">
    <div class="section-head">Payment History</div>
    <div class="feed-card">
      ${ud.payments.map(p=>`<div class="feed-item">
        <div class="feed-dot" style="background:var(--sage-50);color:var(--sage-700)">&#10003;</div>
        <div class="feed-body"><div class="feed-title">${p.date}</div><div class="feed-meta">${p.method}</div></div>
        <div class="feed-val" style="color:var(--sage-700)">$${p.amount}</div>
      </div>`).join('')}
    </div>
  </div>`;

  // Secondary — Late fees + actions
  h+=`<div class="cl-secondary">
    ${ud.lateFees.length?`<div class="section-head">Late Fees</div>${ud.lateFees.map(f=>`<div class="nudge nudge-urgent">
      <div class="nudge-icon" style="background:var(--accent-50)">&#9888;</div>
      <div class="nudge-body"><div class="nudge-title">$${f.amount} — ${f.reason}</div><div class="nudge-meta">${f.date}</div></div>
    </div>`).join('')}`:''}
    <div style="display:flex;gap:8px;margin-top:16px"><button class="cta-big cta-action" data-action="demo-pay" style="flex:1">Make Payment</button><button class="btn btn-outline" style="flex:1;justify-content:center">Request Statement</button></div>
  </div>`;

  h+=`</div>`;
  return html+`<div class="content">${h}</div>`;
}
function renderUnitDetail(){
  const uid=S.unitDetail;
  const ud=D.unitDetails[uid];
  const dq=D.delinquents.find(d=>d.unit===uid);
  if(!ud){S.unitDetail=null;return renderMoney();}
  let h=`<div class="page-header"><div class="fb"><div><h1>Unit ${uid}</h1><div class="sub">${ud.owner} &middot; ${ud.email} &middot; ${ud.phone}</div></div><button class="btn btn-outline btn-sm" style="border-color:rgba(255,255,255,.3);color:#fff" data-action="back-from-unit">&larr; Back</button></div></div>`;
  h+=`<div class="content">`;
  h+=`<div class="grid-2 mb-m">
    <div class="card-flat"><div class="txs tm">Current Balance</div><div class="tb" style="font-size:1.5rem;color:${ud.balance>0?'var(--accent-700)':'var(--sage-700)'}">$${ud.balance.toLocaleString()}</div></div>
    <div class="card-flat"><div class="txs tm">Monthly Assessment</div><div class="tb" style="font-size:1.5rem">$${ud.monthlyFee}</div></div>
  </div>`;
  // Payment history
  h+=`<div class="stitle">Payment History</div><table style="width:100%;border-collapse:collapse;font-size:.85rem"><thead><tr style="border-bottom:2px solid var(--ink-200)"><th style="text-align:left;padding:8px">Date</th><th style="text-align:left;padding:8px">Method</th><th style="text-align:right;padding:8px">Amount</th></tr></thead><tbody>`;
  h+=ud.payments.map(p=>`<tr style="border-bottom:1px solid var(--ink-50)"><td style="padding:8px">${p.date}</td><td style="padding:8px">${p.method}</td><td style="text-align:right;padding:8px;font-weight:600;color:var(--sage-700)">$${p.amount}</td></tr>`).join('');
  h+=`</tbody></table>`;
  // Late fees
  if(ud.lateFees.length){
    h+=`<div class="stitle mt-m">Late Fees Applied</div>`;
    h+=ud.lateFees.map(f=>`<div class="card-flat mb-s" style="background:var(--accent-50)"><div class="fb"><div><div class="txs tb">${f.reason}</div><div class="txs tm">${f.date}</div></div><span class="tb" style="color:var(--accent-700)">$${f.amount}</span></div></div>`).join('');
  }
  // Actions
  h+=`<div class="stitle mt-m">Actions</div><div class="fg flex-wrap">
    <button class="btn btn-sm btn-outline" data-action="show-modal" data-modal="record-payment">Record Payment</button>
    <button class="btn btn-sm btn-outline" data-action="show-modal" data-modal="send-reminder">Send Reminder</button>
    <button class="btn btn-sm btn-outline" data-action="show-modal" data-modal="add-late-fee">Add Late Fee</button>
    <button class="btn btn-sm btn-outline" data-action="show-modal" data-modal="add-special-assessment">Add Special Assessment</button>
  </div>`;
  // Unit invoices
  const uInvs=D.unitInvoices.filter(i=>i.unit===uid);
  if(uInvs.length){
    h+=`<div class="stitle mt-m">Invoices</div>`;
    h+=uInvs.map(i=>{
      const stCls=i.status==='paid'?'pill-sage':i.status==='sent'?'pill-amber':'pill-ink';
      return `<div class="card-flat mb-s"><div class="fb"><div><div class="ts tb">${i.description}</div><div class="txs tm">${i.date} &middot; ${i.type}</div></div><div class="fg"><span class="tb">$${i.amount}</span><span class="pill ${stCls}">${i.status}</span></div></div></div>`;
    }).join('');
  }
  h+=`</div>`;
  return h;
}
function rMoneyOverview(){
  const operatingCash=31200;
  const budgetTotal=D.budget.reduce((s,b)=>s+b.budget,0);
  const budgetActual=D.budget.reduce((s,b)=>s+b.actual,0);
  const budgetRemain=budgetTotal-budgetActual;
  const budgetPct=Math.round(budgetActual/budgetTotal*100);
  const budgetColor=budgetPct>100?'var(--accent-500)':budgetPct>80?'var(--amber-500)':'var(--sage-500)';
  const reservePct=72;
  const reserveTarget=115000;
  const reserveFunded=82500;
  const reserveRemain=reserveTarget-reserveFunded;
  const reserveColor=reservePct>=75?'var(--sage-500)':reservePct>=50?'var(--amber-500)':'var(--accent-500)';
  const collectionRate=94;
  const balances=[31200,35533,32033,30033,27693,26493,25293,31200];

  let h=`<div class="consumer-layout">`;

  // Hero — full width
  h+=`<div class="cl-full"><div class="hero">
    <div class="hero-greeting">Your building's operating cash</div>
    <div class="hero-num" style="color:var(--sage-700)" data-countup="$${operatingCash}">$${operatingCash.toLocaleString()}</div>
    <div style="margin-top:12px">${renderSparkline(balances,180,40,'var(--sage-500)')}</div>
  </div></div>`;

  // Primary — stats + nudges
  h+=`<div class="cl-primary">
    <div class="section-head">Key Numbers</div>
    <div class="hscroll-row stagger-in">
      <div class="hscroll-card" data-action="tab" data-view="money" data-tab="who-owes">
        <div class="hsc-val" style="color:var(--sage-700)" data-countup="${collectionRate}%">${collectionRate}%</div>
        <div class="hsc-label">Collected</div>
      </div>
      <div class="hscroll-card" data-action="tab" data-view="money" data-tab="reserves">
        <div class="hsc-val" style="color:var(--mist-700)" data-countup="$82500">$82.5K</div>
        <div class="hsc-label">Reserve Fund</div>
      </div>
      <div class="hscroll-card" data-action="tab" data-view="money" data-tab="who-owes">
        <div class="hsc-val" style="color:var(--accent-700)" data-countup="$8420">$8,420</div>
        <div class="hsc-label">Receivable</div>
      </div>
      <div class="hscroll-card">
        <div class="hsc-val" style="color:var(--sage-700)" data-countup="$12080">$12,080</div>
        <div class="hsc-label">Net Income</div>
      </div>
    </div>
    <div class="nudge ${budgetPct>80?'nudge-warn':'nudge-info'}" data-action="tab" data-view="money" data-tab="budget">
      <div class="nudge-icon" style="background:${budgetPct>80?'var(--amber-50)':'var(--mist-50)'}">&#128200;</div>
      <div class="nudge-body">
        <div class="nudge-title">You've used ${budgetPct}% of your budget — $${(budgetRemain/1000).toFixed(0)}K remaining</div>
        <div style="margin-top:6px"><div class="pbar-lg"><div class="fill" style="width:${Math.min(budgetPct,100)}%;background:${budgetColor}"></div></div></div>
      </div>
      <div class="nudge-arrow">&rsaquo;</div>
    </div>
    <div class="nudge ${reservePct>=75?'nudge-good':'nudge-warn'}" data-action="tab" data-view="money" data-tab="reserves">
      <div class="nudge-icon" style="background:${reservePct>=75?'var(--sage-50)':'var(--amber-50)'}">&#127974;</div>
      <div class="nudge-body">
        <div class="nudge-title">${reservePct}% to fully funded — $${(reserveRemain/1000).toFixed(1)}K to go</div>
        <div style="margin-top:6px"><div class="pbar-lg"><div class="fill" style="width:${reservePct}%;background:${reserveColor}"></div></div></div>
      </div>
      <div class="nudge-arrow">&rsaquo;</div>
    </div>
  </div>`;

  // Secondary — feed + reports
  h+=`<div class="cl-secondary">
    <div class="section-head">Money Movement</div>
    <div class="feed-card">
      ${D.glEntries.slice(0,4).map(e=>{
        const isIncome=e.credit==='4000';
        return `<div class="feed-item">
          <div class="feed-dot" style="background:${isIncome?'var(--sage-50)':'var(--accent-50)'};color:${isIncome?'var(--sage-700)':'var(--accent-700)'}">${isIncome?'&#8593;':'&#8595;'}</div>
          <div class="feed-body"><div class="feed-title">${e.memo}</div><div class="feed-meta">${e.date} &middot; ${e.source}</div></div>
          <div class="feed-val" style="color:${isIncome?'var(--sage-700)':'var(--ink-700)'}">${isIncome?'+':'-'}$${e.amount.toLocaleString()}</div>
        </div>`;
      }).join('')}
    </div>
    <div class="hscroll-row stagger-in" style="margin-top:12px">
      <div class="hscroll-card" data-action="show-report" data-report="income"><div style="font-size:1.2rem">&#128196;</div><div class="hsc-label">Income Statement</div></div>
      <div class="hscroll-card" data-action="show-report" data-report="balance"><div style="font-size:1.2rem">&#128200;</div><div class="hsc-label">Balance Sheet</div></div>
      <div class="hscroll-card" data-action="show-report" data-report="delinquency"><div style="font-size:1.2rem">&#128209;</div><div class="hsc-label">Delinquency</div></div>
    </div>
  </div>`;

  h+=`</div>`;
  return h;
}
function rWhoOwes(){
  let h=`<div class="fb mb-m"><div><span class="tb" style="font-size:1.1rem">$8,420 Total Owed</span><span class="txs tm" style="margin-left:8px">7 units with balances</span></div></div>`;
  // Aging summary
  const aging={current:0,d30:0,d60:0,d90:0};
  D.delinquents.forEach(d=>{const a=parseInt(d.owed.replace(/[$,]/g,''));if(d.days>=90)aging.d90+=a;else if(d.days>=60)aging.d60+=a;else if(d.days>=30)aging.d30+=a;else aging.current+=a;});
  h+=`<div class="grid-2 grid-2 mb-m" style="grid-template-columns:repeat(4,1fr)">
    <div class="card-flat" style="text-align:center"><div class="txs tm">Current</div><div class="ts tb">$${aging.current.toLocaleString()}</div></div>
    <div class="card-flat" style="text-align:center"><div class="txs tm">30-59 Days</div><div class="ts tb" style="color:var(--amber-700)">$${aging.d30.toLocaleString()}</div></div>
    <div class="card-flat" style="text-align:center"><div class="txs tm">60-89 Days</div><div class="ts tb" style="color:var(--accent-700)">$${aging.d60.toLocaleString()}</div></div>
    <div class="card-flat" style="text-align:center"><div class="txs tm">90+ Days</div><div class="ts tb" style="color:var(--accent-700)">$${aging.d90.toLocaleString()}</div></div>
  </div>`;
  h+=D.delinquents.map(d=>{
    const cls=d.days>=60?'var(--accent-700)':d.days>=30?'var(--amber-700)':'var(--ink-600)';
    return `<div style="display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid var(--ink-50);cursor:pointer" data-action="open-unit" data-unit="${d.unit}">
      <div style="width:44px;height:44px;border-radius:10px;background:var(--ink-50);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:.85rem">${d.unit}</div>
      <div style="flex:1"><div class="tb">${d.name}</div><div class="txs tm">${d.status} &middot; ${d.days} days</div></div>
      <div style="text-align:right"><div class="tb" style="color:${cls}">${d.owed}</div></div>
      <div class="fg"><button class="btn btn-sm btn-outline" data-action="open-case-for" data-unit="${d.unit}">Open Case</button><button class="btn btn-sm btn-outline" data-action="show-modal" data-modal="send-reminder">Remind</button></div>
      <span style="color:var(--ink-300)">&rsaquo;</span>
    </div>`;
  }).join('');
  return h;
}
function rSpending(){
  let h=`<div class="fb mb-m"><div class="sub-nav" style="margin-bottom:0">
    ${['votes','orders','invoices','history'].map(s=>`<div class="snb${S.spendingSub===s?' active':''}" data-action="spending-sub" data-sub="${s}">${{votes:'Pending Votes',orders:'Work Orders',invoices:'Invoices',history:'History'}[s]}</div>`).join('')}
  </div><button class="btn btn-primary btn-sm" data-action="show-modal" data-modal="create-spending">+ Request Approval</button></div>`;
  if(S.spendingSub==='votes'){
    const pending=D.spendingItems.filter(s=>s.status==='pending');
    h+=pending.map(sp=>{
      const userVote=S.spendingVotes[sp.id];
      const app=sp.approve+(userVote==='approve'?1:0);
      const den=sp.deny+(userVote==='deny'?1:0);
      const rem=sp.total-app-den;
      return `<div class="card mb-m">
        <div class="fb"><div class="fg"><span class="pill ${sp.priority==='urgent'?'pill-red':'pill-ink'}">${sp.priority}</span><span class="tb">${sp.title}</span></div><span class="tb">${sp.amount}</span></div>
        <div class="txs tm mt-s">${sp.desc}</div>
        <div class="vote-bar"><div class="vb-a" style="width:${(app/sp.total*100)}%"></div><div class="vb-d" style="width:${(den/sp.total*100)}%"></div><div class="vb-p" style="width:${(rem/sp.total*100)}%"></div></div>
        <div class="fb txs"><span style="color:var(--sage-700)">${app} Approve</span><span style="color:var(--accent-700)">${den} Deny</span><span class="tm">${rem} Remaining</span></div>
        <div class="card-flat mt-s" style="background:var(--mist-50);border-color:var(--mist-100)"><div class="txs tb" style="color:var(--mist-700)">Funding: ${sp.fundRec}</div><div class="txs tm">${sp.fundAvail}</div></div>
        ${!userVote?`<div class="fg mt-s"><button class="btn btn-sage btn-sm" data-action="vote" data-id="${sp.id}" data-choice="approve">&#10003; Approve</button><button class="btn btn-sm btn-outline" style="border-color:var(--accent-500);color:var(--accent-700)" data-action="vote" data-id="${sp.id}" data-choice="deny">&#10007; Deny</button></div>`:`<div class="mt-s pill ${userVote==='approve'?'pill-sage':'pill-red'}">You voted: ${userVote}</div>`}
      </div>`;
    }).join('');
    if(!pending.length)h+=`<div class="card-flat" style="text-align:center;padding:40px"><div class="tm">No pending spending votes</div></div>`;
  } else if(S.spendingSub==='orders'){
    h+=`<div class="fb mb-m"><span class="tb">Work Orders</span><button class="btn btn-sm btn-outline" data-action="show-modal" data-modal="create-wo">+ Create Work Order</button></div>`;
    h+=D.workOrders.map(wo=>{
      const stCls=wo.status==='draft'?'pill-ink':wo.status==='gl_posted'?'pill-sage':'pill-amber';
      return `<div class="card mb-s">
        <div class="fb"><div><div class="fg"><span class="pill ${stCls}">${wo.status.replace('_',' ')}</span><span class="tb">${wo.id}</span></div><div class="tb mt-s">${wo.title}</div><div class="txs tm">${wo.vendor} &middot; Created ${wo.createdDate}${wo.caseId?' &middot; Linked: '+wo.caseId:''}</div></div><span class="tb">$${wo.amount.toLocaleString()}</span></div>
        <div class="lc-track mt-s">${wo.lifecycle.map((st,i)=>`<div class="lc-s ${i<wo.currentStep?'lc-done':i===wo.currentStep?'lc-cur':'lc-fut'}">${i<wo.currentStep?'&#10003; ':''}${st}</div>`).join('')}</div>
        ${wo.status==='draft'?`<div class="fg mt-s"><button class="btn btn-sage btn-sm" data-action="advance-wo" data-id="${wo.id}">Approve</button><button class="btn btn-sm btn-outline" style="color:var(--accent-700)">Reject</button></div>`:''}
        ${wo.status==='invoiced'?`<div class="fg mt-s"><button class="btn btn-sage btn-sm" data-action="advance-wo" data-id="${wo.id}">Mark Paid</button></div>`:''}
        ${wo.status==='approved'?`<div class="fg mt-s"><button class="btn btn-sm btn-outline" data-action="advance-wo" data-id="${wo.id}">Receive Invoice</button></div>`:''}
      </div>`;
    }).join('');
  } else if(S.spendingSub==='invoices'){
    h+=`<div class="fb mb-m"><span class="tb">Unit Invoices</span><button class="btn btn-sm btn-outline" data-action="show-modal" data-modal="create-invoice">+ Create Invoice</button></div>`;
    h+=D.unitInvoices.map(inv=>{
      const stCls=inv.status==='paid'?'pill-sage':inv.status==='sent'?'pill-amber':'pill-ink';
      return `<div class="card-flat mb-s"><div class="fb"><div><div class="ts tb">${inv.description}</div><div class="txs tm">Unit ${inv.unit} &middot; ${inv.date} &middot; ${inv.type.replace(/_/g,' ')}</div></div><div class="fg"><span class="tb">$${inv.amount}</span><span class="pill ${stCls}">${inv.status}</span>
        ${inv.status==='draft'?`<button class="btn btn-sm btn-outline" data-action="send-invoice" data-id="${inv.id}">Send</button>`:''}
        ${inv.status==='sent'?`<button class="btn btn-sm btn-outline" data-action="pay-invoice" data-id="${inv.id}">Mark Paid</button>`:''}
      </div></div></div>`;
    }).join('');
  } else {
    h+=`<div class="stitle">Completed Transactions</div>`;
    const completed=D.workOrders.filter(w=>w.status==='gl_posted'||w.status==='paid');
    h+=completed.map(wo=>`<div class="card-flat mb-s"><div class="fb"><div><div class="ts tb">${wo.title}</div><div class="txs tm">${wo.vendor} &middot; ${wo.createdDate}</div></div><div class="fg"><span class="tb">$${wo.amount.toLocaleString()}</span><span class="pill pill-sage">${wo.status.replace('_',' ')}</span></div></div></div>`).join('');
    if(!completed.length)h+=`<div class="card-flat" style="text-align:center;padding:40px"><div class="tm">Spending history will appear here</div></div>`;
  }
  return h;
}
function rBudget(){
  let h=`<div class="fb mb-m"><span class="tb">Budget vs Actual - YTD</span><span class="txs tm">8 of 12 months</span></div>`;
  // Bar chart visualization
  const maxBudget=Math.max(...D.budget.map(b=>b.budget));
  h+=`<div style="margin-bottom:20px;padding:16px;background:var(--ink-50);border-radius:var(--rad)">
    <div class="bar-chart" style="height:140px;align-items:flex-end">
      ${D.budget.map(b=>{
        const over=b.pct>90;
        const h1=Math.max(8,(b.actual/maxBudget)*120);
        const color=over?'var(--accent-500)':'var(--sage-500)';
        const shortCat=b.cat.split(' ')[0].substring(0,8);
        return `<div class="bar-col"><div class="bar-val" style="color:${over?'var(--accent-700)':'var(--ink-600)'}">${b.pct}%</div><div class="bar" style="height:${h1}px;background:${color};--fill-w:100%"></div><div class="bar-label">${shortCat}</div></div>`;
      }).join('')}
    </div>
    <div class="fg mt-s" style="justify-content:center;gap:16px"><span class="txs fg" style="gap:4px"><span style="width:10px;height:10px;border-radius:2px;background:var(--sage-500)"></span> Under budget</span><span class="txs fg" style="gap:4px"><span style="width:10px;height:10px;border-radius:2px;background:var(--accent-500)"></span> Over 90%</span></div>
  </div>`;
  h+=`<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:.85rem">
    <thead><tr style="border-bottom:2px solid var(--ink-200)"><th style="text-align:left;padding:8px 12px">Category</th><th style="text-align:right;padding:8px 12px">Budget</th><th style="text-align:right;padding:8px 12px">Actual</th><th style="text-align:right;padding:8px 12px">%</th><th style="width:120px;padding:8px 12px"></th></tr></thead>
    <tbody>${D.budget.map(b=>{
      const over=b.pct>90;
      return `<tr style="border-bottom:1px solid var(--ink-50)">
        <td style="padding:8px 12px;font-weight:500">${b.cat}</td>
        <td style="text-align:right;padding:8px 12px">$${(b.budget/1000).toFixed(0)}K</td>
        <td style="text-align:right;padding:8px 12px">$${(b.actual/1000).toFixed(1)}K</td>
        <td style="text-align:right;padding:8px 12px;font-weight:600;color:${over?'var(--accent-700)':'var(--ink-700)'}">${b.pct}%</td>
        <td style="padding:8px 12px"><div class="pbar"><div class="fill ${over?'fill-red':'fill-sage'}" style="width:${Math.min(b.pct,100)}%"></div></div></td>
      </tr>`;
    }).join('')}</tbody>
    <tfoot><tr style="border-top:2px solid var(--ink-300)"><td style="padding:8px 12px;font-weight:700">Total</td><td style="text-align:right;padding:8px 12px;font-weight:700">$${(D.budget.reduce((s,b)=>s+b.budget,0)/1000).toFixed(0)}K</td><td style="text-align:right;padding:8px 12px;font-weight:700">$${(D.budget.reduce((s,b)=>s+b.actual,0)/1000).toFixed(1)}K</td><td style="text-align:right;padding:8px 12px;font-weight:700">${Math.round(D.budget.reduce((s,b)=>s+b.actual,0)/D.budget.reduce((s,b)=>s+b.budget,0)*100)}%</td><td></td></tr></tfoot>
  </table></div>`;
  return h;
}
function rReserves(){
  const totalFunded=D.reserves.reduce((s,r)=>s+r.funded,0);
  const totalTarget=D.reserves.reduce((s,r)=>s+r.target,0);
  const overallPct=Math.round(totalFunded/totalTarget*100);
  const overallColor=overallPct<50?'var(--accent-500)':overallPct<75?'var(--amber-500)':'var(--sage-500)';
  const overallTextColor=overallPct<50?'var(--accent-700)':overallPct<75?'var(--amber-700)':'var(--sage-700)';
  const totalRemain=totalTarget-totalFunded;

  // Consumer layout wrapper
  const maxTarget=Math.max(...D.reserves.map(r=>r.target));
  let h=`<div class="consumer-layout">`;

  // cl-full: Hero + progress bar
  h+=`<div class="cl-full">
    <div class="hero" style="border-radius:var(--rad-xl);margin-bottom:12px">
      <div class="hero-greeting">Reserve Fund Balance</div>
      <div class="hero-num" style="color:${overallTextColor}" data-countup="$${totalFunded}">$${totalFunded.toLocaleString()}</div>
      <div class="hero-sub ${overallPct>=75?'good':overallPct>=50?'warn':'bad'}">${overallPct}% of $${(totalTarget/1000).toFixed(0)}K goal</div>
    </div>
    <div style="padding:0 4px;margin-bottom:12px">
      <div class="pbar-lg"><div class="fill" style="width:${overallPct}%;background:${overallColor}"></div></div>
      <div class="pbar-label"><span style="color:var(--ink-500)">${overallPct}% funded</span><span style="color:var(--ink-500)">$${(totalTarget/1000).toFixed(0)}K goal</span></div>
    </div>
  </div>`;

  // cl-primary: Goal nudge + bar chart
  h+=`<div class="cl-primary">`;
  if(overallPct<100){
    h+=`<div class="nudge ${overallPct>=75?'nudge-good':'nudge-warn'}">
      <div class="nudge-icon" style="background:${overallPct>=75?'var(--sage-50)':'var(--amber-50)'}">&#127974;</div>
      <div class="nudge-body"><div class="nudge-title">$${(totalRemain/1000).toFixed(1)}K to fully funded</div><div class="nudge-meta">Contributing $4,333/month &middot; $52K annual</div></div>
    </div>`;
  } else {
    h+=`<div class="celebration"><div class="cel-emoji">&#127881;</div><div class="cel-title">Reserves fully funded!</div><div class="cel-sub">Outstanding financial stewardship</div></div>`;
  }
  h+=`<div style="margin:16px 0;padding:16px;background:var(--ink-50);border-radius:var(--rad)">
    <div class="bar-chart" style="height:130px;align-items:flex-end">
      ${D.reserves.map(r=>{
        const h1=Math.max(8,(r.funded/maxTarget)*110);
        const color=r.pct<50?'var(--accent-500)':r.pct<75?'var(--amber-500)':'var(--sage-500)';
        const shortName=r.item.split(' ')[0].substring(0,8);
        return `<div class="bar-col"><div class="bar-val">${r.pct}%</div><div class="bar" style="height:${h1}px;background:${color};--fill-w:100%"></div><div class="bar-label">${shortName}</div></div>`;
      }).join('')}
    </div>
  </div>`;
  h+=`</div>`;

  // cl-secondary: Line items + contribution card
  h+=`<div class="cl-secondary">`;
  h+=`<div class="stagger-in">${D.reserves.map(r=>`<div class="card-flat mb-s">
    <div class="fb"><span class="tb">${r.item}</span><span class="txs tm">Target year: ${r.nextDue}</span></div>
    <div class="fb mt-s"><span class="ts">$${(r.funded/1000).toFixed(1)}K of $${(r.target/1000).toFixed(0)}K</span><span class="ts tb" style="color:${r.pct<50?'var(--accent-700)':r.pct<75?'var(--amber-700)':'var(--sage-700)'}">${r.pct}%</span></div>
    <div class="pbar mt-s"><div class="fill ${r.pct<50?'fill-red':r.pct<75?'fill-amber':'fill-sage'}" style="width:${r.pct}%"></div></div>
  </div>`).join('')}</div>`;
  h+=`<div class="nudge nudge-info" style="margin-top:12px">
    <div class="nudge-icon" style="background:var(--mist-50)">&#128197;</div>
    <div class="nudge-body"><div class="nudge-title">Monthly Contribution: $4,333</div><div class="nudge-meta">$52,000 annual &middot; Reserve study due for update</div></div>
  </div>`;
  h+=`</div>`;

  h+=`</div>`; // close consumer-layout
  return h;
}
function rLedger(){
  let h=`<div class="fb mb-m"><span class="tb">General Ledger</span><div class="fg">
    <div class="sub-nav" style="margin-bottom:0">${['transactions','coa'].map(s=>`<div class="snb${(S.ledgerSub||'transactions')===s?' active':''}" data-action="ledger-sub" data-sub="${s}">${{transactions:'Transactions',coa:'Account Structure'}[s]}</div>`).join('')}</div>
  </div></div>`;
  // Running balance sparkline
  if((S.ledgerSub||'transactions')==='transactions'){
    const balances=[31200,35533,32033,30033,27693,26493,25293,31200];
    h+=`<div class="card-flat mb-m" style="display:flex;align-items:center;gap:16px;background:var(--ink-50)">
      <div><div class="txs tm">Running Balance</div><div class="tb">$31,200</div></div>
      ${renderSparkline(balances,160,36,'var(--sage-500)')}
    </div>`;
  }
  if((S.ledgerSub||'transactions')==='coa'){
    h+=`<table style="width:100%;border-collapse:collapse;font-size:.85rem">
      <thead><tr style="border-bottom:2px solid var(--ink-200)"><th style="text-align:left;padding:8px">Acct #</th><th style="text-align:left;padding:8px">Name</th><th style="padding:8px">Type</th><th style="text-align:right;padding:8px">Balance</th></tr></thead>
      <tbody>${D.chartOfAccounts.map(a=>{
        const typeCls=a.type==='Asset'?'pill-sage':a.type==='Liability'?'pill-red':a.type==='Equity'?'pill-mist':a.type==='Income'?'pill-sage':'pill-amber';
        return `<tr style="border-bottom:1px solid var(--ink-50)"><td style="padding:8px;font-weight:600">${a.num}</td><td style="padding:8px">${a.name}</td><td style="padding:8px"><span class="pill ${typeCls}">${a.type}</span></td><td style="text-align:right;padding:8px;font-weight:600">$${a.balance.toLocaleString()}</td></tr>`;
      }).join('')}</tbody>
    </table>`;
  } else {
    // Double-entry GL
    h+=`<table style="width:100%;border-collapse:collapse;font-size:.82rem">
      <thead><tr style="border-bottom:2px solid var(--ink-200)"><th style="text-align:left;padding:8px">Date</th><th style="text-align:left;padding:8px">Memo</th><th style="padding:8px">Debit Acct</th><th style="padding:8px">Credit Acct</th><th style="text-align:right;padding:8px">Amount</th><th style="padding:8px">Source</th></tr></thead>
      <tbody>${D.glEntries.map(e=>{
        const dAcct=D.chartOfAccounts.find(a=>a.num===e.debit);
        const cAcct=D.chartOfAccounts.find(a=>a.num===e.credit);
        return `<tr class="row-hover" style="border-bottom:1px solid var(--ink-50);transition:background .15s"><td style="padding:8px" class="tm">${e.date}</td><td style="padding:8px">${e.memo}</td><td style="padding:8px"><span class="txs">${e.debit} ${dAcct?dAcct.name:''}</span></td><td style="padding:8px"><span class="txs">${e.credit} ${cAcct?cAcct.name:''}</span></td><td style="text-align:right;padding:8px;font-weight:600">$${e.amount.toLocaleString()}</td><td style="padding:8px"><span class="pill pill-ink">${e.source}</span></td></tr>`;
      }).join('')}</tbody>
    </table>`;
  }
  return h;
}

/* ===== CASES VIEW ===== */
function renderCases(){
  if(S.caseDetail)return renderCaseDetail();
  let html=rHeader('Cases','Track and resolve issues',
    [{lb:'Open',val:'5',sm:'cases active'},{lb:'Urgent',val:'1',sm:'needs attention'},{lb:'Requests',val:'3',sm:'from residents'},{lb:'Resolved',val:'12',sm:'this year'}]);
  html+=rTabs('cases',[{id:'open',label:'Open Cases'},{id:'requests',label:'Requests'},{id:'resolved',label:'Resolved'}]);
  html+=`<div class="content">${({open:rCasesOpen,requests:rCasesRequests,resolved:rCasesResolved}[S.tabs.cases]||rCasesOpen)()}</div>`;
  return html;
}
function rCasesOpen(){
  let h=`<div class="fb mb-m"><button class="btn btn-primary" data-action="wizard-open">+ New Case</button>
    <div class="fbar"><div class="fbtn${S.caseFilter==='all'?' active':''}" data-action="case-filter" data-filter="all">All</div><div class="fbtn${S.caseFilter==='mine'?' active':''}" data-action="case-filter" data-filter="mine">My Cases</div><div class="fbtn${S.caseFilter==='overdue'?' active':''}" data-action="case-filter" data-filter="overdue">Overdue</div></div>
  </div>`;
  h+=`<div class="alert alert-mist mb-m"><span>&#128161;</span><div>All cases default to <strong>Pre-Legal</strong> approach. The board can escalate to legal action at any point if needed.</div></div>`;
  const sorted=[...D.cases].sort((a,b)=>{const p={urgent:0,high:1,medium:2,low:3};return p[a.priority]-p[b.priority]});
  const filtered=sorted.filter(c=>{
    if(S.caseFilter==='mine')return c.assignee==='Jane Smith';
    if(S.caseFilter==='overdue')return c.priority==='urgent';
    return true;
  });
  h+=`<div class="stagger-in">`;
  h+=filtered.map(c=>{
    const pct=Math.round(c.step/c.totalSteps*100);
    const pCls={urgent:'pill-red',high:'pill-red',medium:'pill-amber',low:'pill-ink'}[c.priority];
    return `<div class="card mb-s" style="cursor:pointer" data-action="open-case" data-id="${c.id}">
      <div class="fb"><div class="fg"><span class="pill ${pCls}">${c.priority}</span><span class="tb">${c.id}</span></div><span class="pill pill-mist">${c.approach}</span></div>
      <div class="tb mt-s">${c.title}</div>
      <div class="fg mt-s"><span class="txs tm">Assigned: ${c.assignee}</span><span class="txs tm">&middot; ${c.group}</span></div>
      <div class="fb mt-s"><div class="pbar" style="flex:1;margin-right:12px"><div class="fill fill-sage" style="width:${pct}%"></div></div><span class="txs tb">Step ${c.step}/${c.totalSteps}</span></div>
    </div>`;
  }).join('');
  h+=`</div>`;
  return h;
}
function rCasesRequests(){
  let h=`<div class="stitle">Resident Requests</div>`;
  h+=D.requests.map(r=>`<div class="card-flat mb-s">
    <div class="fb"><div><div class="tb">${r.subject}</div><div class="txs tm">${r.from} &middot; ${r.date}</div></div><div class="fg"><span class="pill ${r.status==='New'?'pill-amber':'pill-ink'}">${r.status}</span><button class="btn btn-sm btn-outline" data-action="wizard-open">Convert to Case</button></div></div>
  </div>`).join('');
  return h;
}
function rCasesResolved(){
  return `<div style="text-align:center;padding:40px"><div style="font-size:2rem;margin-bottom:8px">&#10003;</div><div class="tb">12 cases resolved this year</div><div class="txs tm mt-s">Average resolution: 18 days</div>
    <div class="mt-m">${[{t:'Unit 6A - Parking violation',d:'Resolved Sep 28'},{t:'Lobby door repair',d:'Resolved Sep 15'},{t:'Unit 10B - Noise complaint',d:'Resolved Aug 22'}].map(c=>`<div class="card-flat mb-s" style="text-align:left"><div class="fb"><span class="ts">${c.t}</span><span class="pill pill-sage">Resolved</span></div><div class="txs tm">${c.d}</div></div>`).join('')}</div>
  </div>`;
}
function renderCaseDetail(){
  const c=D.caseDetail;
  const totalSteps=c.phases.reduce((s,p)=>s+p.steps.length,0);
  const doneSteps=c.phases.reduce((s,p)=>s+p.steps.filter(st=>S.checked.has(st.id)).length,0);
  const progressPct=Math.round(doneSteps/totalSteps*100);
  let h=`<div class="page-header">
    <div style="display:flex;gap:8px;margin-bottom:8px"><span class="pill pill-red">${c.priority}</span><span class="pill pill-mist">${c.approach}</span><span class="pill pill-amber">${c.status}</span></div>
    <h1>${c.id}: ${c.title}</h1>
    <div class="sub">Assigned to: Jane Smith &middot; Created: Aug 1, 2026</div>
  </div>`;
  // Animated progress bar
  h+=`<div style="background:#fff;padding:16px 20px;border:1px solid var(--ink-100);border-top:none">
    <button class="btn btn-outline btn-sm mb-m" data-action="back-to-cases">&larr; Back to Cases</button>
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px">
      ${renderRadial(progressPct,60,progressPct>=100?'var(--sage-500)':'var(--amber-500)')}
      <div><div class="tb">${doneSteps} of ${totalSteps} steps complete</div><div class="txs tm">${progressPct>=100?'Case ready to close':'In progress'}</div></div>
      ${progressPct>=100?'<button class="btn btn-sage btn-sm" data-action="close-case">Close Case</button>':''}
    </div>
    <div class="wiz-progress"><div class="wiz-fill" style="width:${progressPct}%"></div></div>
    <div class="stitle">Workflow Steps</div>`;
  c.phases.forEach(phase=>{
    const phaseDone=phase.steps.filter(st=>S.checked.has(st.id)).length;
    const phaseTotal=phase.steps.length;
    h+=`<div class="mb-m"><div class="fb"><div class="txs tb tm" style="text-transform:uppercase;letter-spacing:.06em">${phase.name}</div><span class="txs tm">${phaseDone}/${phaseTotal}</span></div><div style="margin-top:8px">`;
    phase.steps.forEach(step=>{
      const done=S.checked.has(step.id);
      h+=`<div class="wf-step">
        <div class="wf-c${done?' done':''}" data-action="check-step" data-id="${step.id}">${done?'<span class="pop-in">&#10003;</span>':''}</div>
        <div style="flex:1"><div class="ts ${done?'tm':''}" style="${done?'text-decoration:line-through':''}">${step.label}</div><div class="txs tm">${step.desc}</div></div>
      </div>`;
    });
    h+=`</div></div>`;
  });
  h+=`</div><div style="background:#fff;padding:0 20px 20px;border:1px solid var(--ink-100);border-top:none;border-radius:0 0 var(--rad-xl) var(--rad-xl)">
    <div class="stitle mt-m">Linked Items</div>
    <div class="grid-2 stagger-in"><div class="card-flat"><div class="txs tb">Financial</div><div class="ts">Unit 4A owes $2,100 (90 days)</div></div><div class="card-flat"><div class="txs tb">Documents</div><div class="ts">3 letters sent, 1 return receipt pending</div></div></div>
  </div>`;
  return h;
}

/* ===== WIZARD ===== */
function renderWizard(){
  const w=$('wizard');
  if(!S.wizard){w.innerHTML='';return;}
  const step=S.wizard.step;
  const stepLabels=['Category','Situation','Approach','Details','Review'];
  let body='';
  if(step===1){
    body=`<div class="grid-2">${D.caseCategories.map(g=>`<div class="grp-card${S.wizard.group===g.id?' sel':''}" data-action="wizard-group" data-group="${g.id}">
      <div style="font-size:1.5rem;margin-bottom:6px">${g.icon}</div><div class="tb">${g.label}</div><div class="txs tm mt-s">${g.desc}</div>
    </div>`).join('')}</div>`;
  } else if(step===2){
    const grp=D.caseCategories.find(g=>g.id===S.wizard.group);
    body=`<div class="mb-m txs tm">Select the specific situation:</div>${(grp?grp.situations:[]).map(c=>`<div class="card-flat mb-s" style="cursor:pointer;${S.wizard.situation===c?'border-color:var(--brand-red);background:var(--accent-50)':''}" data-action="wizard-situation" data-sit="${c}"><div class="ts tb">${c}</div></div>`).join('')}`;
  } else if(step===3){
    body=`<div class="mb-m txs tm">Select the resolution approach:</div>${D.caseApproaches.map(a=>`<div class="card-flat mb-s" style="cursor:pointer;${S.wizard.approach===a.id?'border-color:var(--brand-red);background:var(--accent-50)':''}" data-action="wizard-approach" data-approach="${a.id}">
      <div class="ts tb">${a.label}</div><div class="txs tm mt-s">${a.desc}</div>
    </div>`).join('')}`;
  } else if(step===4){
    body=`<div style="display:flex;flex-direction:column;gap:12px">
      <div><label class="txs tb">Title</label><input type="text" value="${S.wizard.form.title||S.wizard.situation||''}" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px" data-action="wizard-field" data-field="title"></div>
      <div><label class="txs tb">Unit (optional)</label><input type="text" placeholder="e.g. 4A" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px" data-action="wizard-field" data-field="unit"></div>
      <div><label class="txs tb">Priority</label><select style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"><option>Low</option><option>Medium</option><option selected>Normal</option><option>High</option><option>Urgent</option></select></div>
      <div><label class="txs tb">Notes</label><textarea rows="3" placeholder="Additional context..." style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></textarea></div>
      <div class="card-flat" style="background:var(--mist-50)"><div class="txs tb" style="color:var(--mist-700)">DACI Auto-Assignment</div><div class="txs tm mt-s">Driver: Jane Smith (Board President)<br>Approver: Board<br>Contributor: Management Company<br>Informed: Unit Owner</div></div>
    </div>`;
  } else if(step===5){
    const grp=D.caseCategories.find(g=>g.id===S.wizard.group);
    const appr=D.caseApproaches.find(a=>a.id===S.wizard.approach);
    body=`<div class="card-flat mb-m"><div class="txs tb tm">CATEGORY</div><div class="ts">${grp?grp.label:''}</div></div>
      <div class="card-flat mb-m"><div class="txs tb tm">SITUATION</div><div class="ts">${S.wizard.situation||''}</div></div>
      <div class="card-flat mb-m"><div class="txs tb tm">APPROACH</div><div class="ts">${appr?appr.label:'Pre-Legal'}</div></div>
      <div class="card-flat mb-m"><div class="txs tb tm">ASSIGNED TO</div><div class="ts">Jane Smith</div></div>`;
  }
  const totalSteps=5;
  const wizPct=Math.round((step/totalSteps)*100);
  w.innerHTML=`<div class="wiz-ov" data-action="wizard-close-bg">
    <div class="wiz-panel" data-stop-click>
      <div class="fb mb-m"><h3>${S.role==='resident'?'Submit Request':'New Case'}</h3><button data-action="wizard-close" style="font-size:1.2rem;color:var(--ink-400)">&times;</button></div>
      <div class="wiz-progress"><div class="wiz-fill" style="width:${wizPct}%"></div></div>
      <div class="wiz-steps">${stepLabels.map((l,i)=>`<div class="wz-s${i+1===step?' active':''}${i+1<step?' done':''}">${i+1<step?'<span class="pop-in">&#10003;</span> ':''}${l}</div>`).join('')}</div>
      ${body}
      <div class="fg mt-m" style="justify-content:flex-end">
        ${step>1?`<button class="btn btn-outline" data-action="wizard-back">&larr; Back</button>`:''}
        ${step<totalSteps?`<button class="btn btn-primary" data-action="wizard-next">Next &rarr;</button>`:`<button class="btn btn-sage" data-action="wizard-create">&#10003; ${S.role==='resident'?'Submit Request':'Create Case'}</button>`}
      </div>
    </div>
  </div>`;
}

/* ===== BOARD VIEW ===== */
function renderBoard(){
  let html=rHeader('Board','Board governance & compliance',D.boardKpis);
  html+=rTabs('board',[{id:'duties',label:'My Duties'},{id:'checklist',label:'Checklist'},{id:'meetings',label:'Meetings'},{id:'votes',label:'Votes'},{id:'comms',label:'Comms'}]);
  html+=`<div class="content">${({duties:rDuties,checklist:rChecklist,meetings:rMeetings,votes:rVotes,comms:rComms}[S.tabs.board]||rDuties)()}</div>`;
  return html;
}
function rDuties(){
  let h=`<div class="stitle">Needs Attention</div><div class="mb-m">${D.fiduciaryAlerts.map(a=>{
    const cls={critical:'alert-red',warning:'alert-amber',info:'alert-mist'}[a.type];
    return `<div class="alert ${cls} mb-s"><span>${a.type==='critical'?'&#9888;':a.type==='warning'?'&#9888;':'&#128161;'}</span><div style="flex:1"><strong>${a.title}</strong></div><button class="btn btn-sm btn-outline" data-action="nav" data-view="${a.actionView}" data-tab="${a.actionTab}">${a.action} &rarr;</button></div>`;
  }).join('')}</div>`;
  h+=`<div class="stitle">Three Fiduciary Duties</div><div class="grid-3 mb-m stagger-in">${D.duties.map(d=>`<div class="card-flat">
    <div class="tb">${d.duty}</div><div class="txs tm mt-s">${d.desc}</div>
    <div class="mt-s">${d.items.map((it,i)=>`<div class="txs" style="padding:3px 0;${i<d.done?'color:var(--sage-700)':''}"><span>${i<d.done?'&#10003;':'&#9675;'}</span> ${it}</div>`).join('')}</div>
    <div class="txs tb mt-s" style="color:var(--sage-700)">${d.done}/${d.total} complete</div>
  </div>`).join('')}</div>`;
  h+=`<div class="stitle">Your Responsibilities</div><table style="width:100%;border-collapse:collapse;font-size:.82rem">
    <thead><tr style="border-bottom:2px solid var(--ink-200)"><th style="text-align:left;padding:8px">Task</th><th style="padding:8px">Priority</th><th style="padding:8px">Status</th></tr></thead>
    <tbody>
      <tr style="border-bottom:1px solid var(--ink-50)"><td style="padding:8px">Review monthly financials</td><td style="padding:8px;text-align:center"><span class="pill pill-amber">Monthly</span></td><td style="padding:8px;text-align:center"><span class="pill pill-sage">Done</span></td></tr>
      <tr style="border-bottom:1px solid var(--ink-50)"><td style="padding:8px">Approve meeting minutes</td><td style="padding:8px;text-align:center"><span class="pill pill-red">Overdue</span></td><td style="padding:8px;text-align:center"><span class="pill pill-amber">Pending</span></td></tr>
      <tr style="border-bottom:1px solid var(--ink-50)"><td style="padding:8px">Sign insurance renewal</td><td style="padding:8px;text-align:center"><span class="pill pill-red">Urgent</span></td><td style="padding:8px;text-align:center"><span class="pill pill-amber">Pending</span></td></tr>
      <tr><td style="padding:8px">Prepare annual meeting agenda</td><td style="padding:8px;text-align:center"><span class="pill pill-mist">Upcoming</span></td><td style="padding:8px;text-align:center"><span class="pill pill-ink">Not started</span></td></tr>
    </tbody>
  </table>`;
  h+=`<div class="card-flat mt-m"><div class="fb"><div><div class="tb">Next Board Meeting</div><div class="txs tm">Oct 24, 2026 &middot; 7:00 PM &middot; Community Room</div></div><button class="btn btn-sm btn-outline" data-action="tab" data-view="board" data-tab="meetings">View &rarr;</button></div></div>`;
  return h;
}
function rChecklist(){
  const doneCount=D.checklist.filter(c=>c.status==='done').length;
  const totalCount=D.checklist.length;
  const clPct=Math.round(doneCount/totalCount*100);
  const grade=clPct>=90?'A':clPct>=80?'B+':clPct>=70?'B':clPct>=60?'C':'D';
  const gradeColor=clPct>=80?'var(--sage-700)':clPct>=60?'var(--amber-700)':'var(--accent-700)';
  const gradeFill=clPct>=80?'var(--sage-500)':clPct>=60?'var(--amber-500)':'var(--accent-500)';
  const cats={};
  D.checklist.forEach(c=>{if(!cats[c.category])cats[c.category]={done:0,total:0};cats[c.category].total++;if(c.status==='done')cats[c.category].done++;});
  const nextGrade=clPct>=90?null:clPct>=80?{grade:'A',need:Math.ceil(totalCount*0.9)-doneCount}:clPct>=70?{grade:'B+',need:Math.ceil(totalCount*0.8)-doneCount}:clPct>=60?{grade:'B',need:Math.ceil(totalCount*0.7)-doneCount}:{grade:'C',need:Math.ceil(totalCount*0.6)-doneCount};

  // Consumer layout wrapper
  const catNames=Object.keys(cats);
  const overdueFilings=D.filings.filter(f=>f.status==='overdue');
  let items=S.clFilter==='overdue'?[...D.checklist].sort((a,b)=>(a.status==='overdue'?0:1)-(b.status==='overdue'?0:1)):
    S.clFilter==='category'?[...D.checklist].sort((a,b)=>a.category.localeCompare(b.category)):D.checklist;

  let h=`<div class="consumer-layout">`;

  // cl-full: Hero + journey track + milestone nudge
  h+=`<div class="cl-full">
    <div class="hero" style="border-radius:var(--rad-xl);margin-bottom:12px">
      <div class="hero-greeting">Compliance Score</div>
      <div class="hero-num" style="color:${gradeColor}" data-countup="${clPct}%">${clPct}%</div>
      <div class="hero-sub ${clPct>=80?'good':clPct>=60?'warn':'bad'}">Grade ${grade} &middot; ${doneCount} of ${totalCount} complete</div>
    </div>
    <div class="journey-track">`;
  catNames.forEach((cat,i)=>{
    const v=cats[cat];
    const catDone=v.done===v.total;
    const catCurrent=!catDone&&v.done>0;
    const dotCls=catDone?'done':catCurrent?'current':'locked';
    h+=`<div class="journey-node"><div class="journey-dot ${dotCls}">${catDone?'&#10003;':catCurrent?v.done:'&#128274;'}</div><div class="journey-label">${cat}</div></div>`;
    if(i<catNames.length-1){
      h+=`<div class="journey-line${catDone?' done':''}"></div>`;
    }
  });
  h+=`</div>`;
  if(nextGrade){
    h+=`<div class="nudge nudge-warn">
      <div class="nudge-icon" style="background:var(--amber-50)">&#127942;</div>
      <div class="nudge-body"><div class="nudge-title">Complete ${nextGrade.need} more item${nextGrade.need>1?'s':''} to reach Grade ${nextGrade.grade}</div><div class="nudge-meta">You're almost there!</div></div>
    </div>`;
  } else {
    h+=`<div class="celebration"><div class="cel-emoji">&#127942;</div><div class="cel-title">Grade ${grade} achieved!</div><div class="cel-sub">Full compliance — outstanding work</div></div>`;
  }
  h+=`</div>`;

  // cl-primary: Filter bar + filings
  h+=`<div class="cl-primary">`;
  h+=`<div class="fb mb-m">
    <div class="fbar" style="margin-bottom:0"><div class="fbtn${S.clFilter==='all'?' active':''}" data-action="cl-filter" data-filter="all">All</div><div class="fbtn${S.clFilter==='overdue'?' active':''}" data-action="cl-filter" data-filter="overdue">Overdue First</div><div class="fbtn${S.clFilter==='category'?' active':''}" data-action="cl-filter" data-filter="category">By Category</div></div>
  </div>`;
  if(overdueFilings.length){
    h+=`<div class="nudge nudge-urgent" style="margin-bottom:12px">
      <div class="nudge-icon" style="background:var(--accent-50)">&#9888;</div>
      <div class="nudge-body"><div class="nudge-title">${overdueFilings.length} filing${overdueFilings.length>1?'s are':' is'} overdue</div><div class="nudge-meta">${overdueFilings.map(f=>f.name).join(', ')}</div></div>
    </div>`;
  }
  h+=`<div class="section-head">Regulatory Filings</div><div class="mb-m">`;
  h+=D.filings.map(f=>{
    const stCls=f.status==='overdue'?'pill-red':f.status==='filed'?'pill-sage':'pill-amber';
    return `<div class="card-flat mb-s"><div class="fb"><div><div class="ts tb">${f.name}</div><div class="txs tm">${f.category} &middot; Due: ${f.dueDate} &middot; Responsible: ${f.responsible}</div></div><div class="fg"><span class="pill ${stCls}">${f.status}</span>${f.status!=='filed'?`<button class="btn btn-sm btn-outline" data-action="file-filing" data-id="${f.id}">Mark Filed</button>`:''}</div></div></div>`;
  }).join('');
  h+=`</div></div>`;

  // cl-secondary: Checklist items
  h+=`<div class="cl-secondary">`;
  h+=`<div class="section-head">Compliance Checklist</div>`;
  h+=items.map(c=>{
    const open=S.expanded.has(c.id);
    const stCls={done:'pill-sage',overdue:'pill-red',upcoming:'pill-amber'}[c.status];
    return `<div class="cl-item">
      <div class="cl-hdr" data-action="expand" data-id="${c.id}">
        <span class="earr${open?' rot':''}" data-action="expand" data-id="${c.id}">&#9654;</span>
        <span class="pill ${stCls}">${c.status}</span>
        <span class="ts tb" style="flex:1">${c.title}</span>
        <span class="txs tm">${c.category}</span>
      </div>
      <div class="cl-body${open?' open':''}">
        <div class="why-p"><div class="txs tb" style="color:var(--amber-700)">Why This Matters</div><div class="txs mt-s">${c.why}</div></div>
        <div class="if-p"><div class="txs tb" style="color:var(--accent-700)">If Not Completed</div><div class="txs mt-s">${c.ifNot}</div></div>
        <div class="how-p"><div class="txs tb mb-s">How To Complete</div>
          ${c.steps.map((st,i)=>{
            const sid=c.id+'-s'+i;
            const chk=S.checkedSteps.has(sid);
            return `<div class="sc"><div class="cc${chk?' chk':''}" data-action="check-cl-step" data-id="${sid}">${chk?'&#10003;':''}</div><div class="txs">${i+1}. ${st}</div></div>`;
          }).join('')}
        </div>
        <div class="txs tm mt-s" style="font-style:italic">Legal citation: ${c.citation}</div>
        <div class="fg mt-s"><button class="btn btn-sm btn-outline">Attach Document</button><button class="btn btn-sm btn-outline">Notify Board</button><button class="btn btn-sm btn-outline">Add to Meeting</button></div>
      </div>
    </div>`;
  }).join('');
  h+=`</div>`;

  h+=`</div>`; // close consumer-layout
  return h;
}
function rMeetings(){
  if(S.meetingDetail)return rMeetingDetail();
  let h=`<div class="fb mb-m"><span class="tb">Meetings</span><button class="btn btn-primary btn-sm" data-action="show-modal" data-modal="create-meeting">+ Schedule Meeting</button></div>`;
  h+=`<div class="stagger-in">${D.meetings.map(m=>{
    const stCls=m.status==='Upcoming'?'pill-sage':m.status==='Scheduled'?'pill-mist':'pill-amber';
    const md=D.meetingDetails[m.id];
    const boardAttendees=md?md.attendees.board.length:0;
    const boardTotal=D.boardMembers.length;
    const attendPct=Math.round(boardAttendees/boardTotal*100);
    return `<div class="card mb-s" style="cursor:pointer" data-action="open-meeting" data-id="${m.id}">
      <div class="fg"><div style="width:50px;height:56px;border-radius:8px;background:var(--navy);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center"><div style="font-size:.65rem;text-transform:uppercase">${m.date.split(' ')[0]}</div><div style="font-size:1.2rem;font-weight:700">${m.date.split(' ')[1]}</div></div>
      <div style="flex:1"><div class="tb">${m.title}</div><div class="txs tm">${m.time} &middot; ${m.location}</div></div>
      ${md?renderRadial(attendPct,40,attendPct>=60?'var(--sage-500)':'var(--amber-500)'):''}
      <span class="pill ${stCls}">${m.status}</span><span style="color:var(--ink-300)">&rsaquo;</span></div>
    </div>`;
  }).join('')}</div>`;
  h+=`<div class="card-flat mt-m"><div class="fb"><div><div class="txs tb">Meeting Cadence</div><div class="txs tm">Board meetings: Monthly &middot; Annual meeting: November</div></div></div></div>`;
  return h;
}
function rMeetingDetail(){
  const m=D.meetings.find(x=>x.id===S.meetingDetail);
  const md=D.meetingDetails[S.meetingDetail];
  if(!m||!md){S.meetingDetail=null;return rMeetings();}
  let h=`<button class="btn btn-outline btn-sm mb-m" data-action="back-from-meeting">&larr; Back to Meetings</button>`;
  h+=`<div class="fb mb-m"><div><div class="tb" style="font-size:1.2rem">${m.title}</div><div class="txs tm">${m.date} &middot; ${m.time} &middot; ${m.location}</div></div><span class="pill ${m.status==='Upcoming'?'pill-sage':'pill-amber'}">${m.status}</span></div>`;
  // Agenda
  h+=`<div class="stitle">Agenda</div><div class="mb-m">${md.agenda.map((a,i)=>`<div style="padding:6px 0;border-bottom:1px solid var(--ink-50)"><span class="txs tm" style="margin-right:8px">${i+1}.</span><span class="ts">${a}</span></div>`).join('')}</div>`;
  // Attendance
  h+=`<div class="stitle">Attendance</div><div class="grid-2 mb-m">
    <div class="card-flat"><div class="txs tb mb-s">Board Members</div>${md.attendees.board.map(b=>`<div class="txs" style="padding:2px 0">&#10003; ${b}</div>`).join('')}</div>
    <div class="card-flat"><div class="txs tb mb-s">Owners & Guests</div>${md.attendees.owners.concat(md.attendees.guests).map(o=>`<div class="txs" style="padding:2px 0">&#10003; ${o}</div>`).join('')}${!md.attendees.owners.length&&!md.attendees.guests.length?'<div class="txs tm">None recorded</div>':''}</div>
  </div>`;
  // Minutes
  h+=`<div class="stitle">Minutes</div><div class="card-flat mb-m">${md.minutes?`<div class="ts">${md.minutes}</div>`:'<textarea rows="4" placeholder="Record meeting minutes..." style="width:100%;padding:8px;border:1px solid var(--ink-200);border-radius:6px"></textarea><button class="btn btn-sm btn-outline mt-s">Save Minutes</button>'}</div>`;
  // Minutes approval
  if(md.minutes){
    const approved=md.minutesApprovals.filter(a=>a.approved).length;
    const total=md.minutesApprovals.length;
    const approvePct=Math.round(approved/total*100);
    h+=`<div class="stitle">Minutes Approval</div><div class="mb-m">`;
    h+=`<div style="display:flex;align-items:center;gap:12px;margin-bottom:12px">
      ${renderRadial(approvePct,50,approvePct>=100?'var(--sage-500)':'var(--amber-500)')}
      <div><div class="txs tb">${approved} of ${total} board members approved</div><div class="txs tm">${approvePct>=100?'All approvals received':'Awaiting remaining approvals'}</div></div>
    </div>`;
    h+=md.minutesApprovals.map(a=>`<div class="fb" style="padding:6px 0;border-bottom:1px solid var(--ink-50)"><div class="fg"><span class="ts">${a.member}</span></div>${a.approved?'<span class="pill pill-sage">&#10003; Approved</span>':'<button class="btn btn-sm btn-outline" data-action="approve-minutes" data-member="'+a.member+'">Approve</button>'}</div>`).join('');
    h+=`</div>`;
  }
  // Votes recorded
  if(md.votes.length){
    h+=`<div class="stitle">Votes Recorded</div>`;
    h+=md.votes.map(v=>`<div class="card-flat mb-s"><div class="fb"><div class="tb">${v.motion}</div><span class="pill ${v.result==='Passed'?'pill-sage':'pill-red'}">${v.result}</span></div><div class="txs tm mt-s">Yes: ${v.yes} &middot; No: ${v.no} &middot; Abstain: ${v.abstain}</div></div>`).join('');
  }
  h+=`<div class="fg mt-m"><button class="btn btn-sm btn-outline" data-action="show-modal" data-modal="record-meeting-vote">Vote on This</button><button class="btn btn-sm btn-outline">Edit Meeting</button><button class="btn btn-sm btn-outline" style="color:var(--accent-700)">Cancel Meeting</button></div>`;
  return h;
}
function rVotes(){
  if(S.electionDetail)return rElectionDetail();
  let h=`<div class="fb mb-m"><span class="tb">Elections & Votes</span><button class="btn btn-primary btn-sm" data-action="show-modal" data-modal="create-election">+ Create Election</button></div>`;
  h+=`<div class="stagger-in">${D.elections.map(e=>{
    const stCls=e.status==='open'?'pill-amber':e.status==='closed'?'pill-mist':e.status==='certified'?'pill-sage':'pill-ink';
    const partColor=e.participation>=e.quorumReq?'var(--sage-500)':'var(--amber-500)';
    return `<div class="card mb-s" style="cursor:pointer" data-action="open-election" data-id="${e.id}">
      <div style="display:flex;gap:14px;align-items:center">
        ${renderRadial(e.participation,56,partColor)}
        <div style="flex:1">
          <div class="fg"><span class="pill pill-mist">${e.type.replace(/_/g,' ')}</span><span class="pill ${stCls}">${e.status}</span></div>
          <div class="tb mt-s">${e.title}</div>
          <div class="txs tm">${e.description}</div>
          <div class="fg mt-s"><span class="txs">${e.ballotItems.length} ballot item(s)</span><span class="txs tm">&middot; Closes: ${e.scheduledClose}</span></div>
        </div>
        <span style="color:var(--ink-300)">&rsaquo;</span>
      </div>
    </div>`;
  }).join('')}</div>`;
  // Legacy votes
  h+=`<div class="stitle mt-m">Other Board Votes</div>`;
  h+=D.votes.map(v=>{
    const total=v.yes+v.no+v.abstain;
    const stCls=v.status==='Passed'?'pill-sage':v.status==='Open'?'pill-amber':'pill-mist';
    return `<div class="card-flat mb-s">
      <div class="fb"><span class="tb">${v.title}</span><span class="pill ${stCls}">${v.status}</span></div>
      <div class="txs tm mt-s">Type: ${v.type}${v.deadline?' &middot; Deadline: '+v.deadline:''}</div>
      ${total>0?`<div class="vote-bar mt-s"><div class="vb-a" style="width:${total?v.yes/total*100:0}%"></div><div class="vb-d" style="width:${total?v.no/total*100:0}%"></div><div class="vb-p" style="width:${total?v.abstain/total*100:0}%"></div></div>
      <div class="fb txs"><span style="color:var(--sage-700)">${v.yes} Yes</span><span style="color:var(--accent-700)">${v.no} No</span><span class="tm">${v.abstain} Abstain</span></div>`:'<div class="txs tm mt-s">No votes cast yet</div>'}
    </div>`;
  }).join('');
  return h;
}
function rElectionDetail(){
  const e=D.elections.find(x=>x.id===S.electionDetail);
  if(!e){S.electionDetail=null;return rVotes();}
  let h=`<button class="btn btn-outline btn-sm mb-m" data-action="back-from-election">&larr; Back to Elections</button>`;
  const stCls=e.status==='open'?'pill-amber':e.status==='closed'?'pill-mist':e.status==='certified'?'pill-sage':'pill-ink';
  h+=`<div class="fb mb-m"><div><div class="tb" style="font-size:1.2rem">${e.title}</div><div class="txs tm">${e.type.replace(/_/g,' ')} &middot; Closes: ${e.scheduledClose}</div></div><span class="pill ${stCls}">${e.status}</span></div>`;
  h+=`<div class="txs mb-m">${e.description}</div>`;
  // Participation with radial progress
  const partColor=e.participation>=e.quorumReq?'var(--sage-500)':'var(--amber-500)';
  h+=`<div class="card-flat mb-m" style="background:var(--mist-50);display:flex;align-items:center;gap:16px">
    ${renderRadial(e.participation,80,partColor)}
    <div style="flex:1"><div class="tb">Participation: ${e.participation}%</div><div class="txs tm">Quorum required: ${e.quorumReq}%</div><span class="pill ${e.participation>=e.quorumReq?'pill-sage':'pill-amber'} mt-s">${e.participation>=e.quorumReq?'Quorum Met':'Below Quorum'}</span></div>
  </div>`;
  // Ballot items
  h+=`<div class="fb mb-s"><span class="stitle" style="margin-bottom:0">Ballot Items</span>${e.status==='draft'?'<button class="btn btn-sm btn-outline" data-action="show-modal" data-modal="add-ballot-item">+ Add Item</button>':''}</div>`;
  h+=e.ballotItems.map(bi=>{
    const totalVotes=bi.votes.reduce((s,v)=>s+v,0);
    return `<div class="card-flat mb-s">
      <div class="fb"><span class="tb">${bi.title}</span><span class="pill pill-ink">${bi.type.replace(/_/g,' ')}</span></div>
      ${totalVotes>0?`<div class="mt-s">${bi.candidates.map((c,i)=>{
        const pct=totalVotes?Math.round(bi.votes[i]/totalVotes*100):0;
        return `<div class="fb txs" style="padding:4px 0"><span>${c}</span><div class="fg"><div class="pbar" style="width:100px"><div class="fill fill-sage" style="width:${pct}%"></div></div><span class="tb">${bi.votes[i]} (${pct}%)</span></div></div>`;
      }).join('')}</div>`:'<div class="txs tm mt-s">No votes cast yet</div>'}
    </div>`;
  }).join('');
  // Compliance checks
  h+=`<div class="stitle mt-m">Compliance Checks</div>`;
  h+=e.complianceChecks.map(c=>`<div class="fb" style="padding:6px 0;border-bottom:1px solid var(--ink-50)"><span class="ts">${c.label}</span><span class="pill ${c.met?'pill-sage':'pill-red'}">${c.met?'Met':'Not Met'}</span>${c.detail?`<span class="txs tm" style="margin-left:8px">${c.detail}</span>`:''}</div>`).join('');
  // Lifecycle actions
  h+=`<div class="fg mt-m">
    ${e.status==='draft'?'<button class="btn btn-sage btn-sm" data-action="election-action" data-id="'+e.id+'" data-act="open">Open Voting</button>':''}
    ${e.status==='open'?'<button class="btn btn-sm btn-outline" data-action="election-action" data-id="'+e.id+'" data-act="close">Close Voting</button>':''}
    ${e.status==='closed'?'<button class="btn btn-sage btn-sm" data-action="election-action" data-id="'+e.id+'" data-act="certify">Certify Results</button>':''}
  </div>`;
  return h;
}
function rComms(){
  let h=`<div class="sub-nav">${['send','templates','announcements','history'].map(s=>`<div class="snb${S.commsSub===s?' active':''}" data-action="comms-sub" data-sub="${s}">${{send:'Send',templates:'Templates',announcements:'Announcements',history:'History'}[s]}</div>`).join('')}</div>`;
  if(S.commsSub==='send'){
    h+=`<div class="stitle">Compose Communication</div>`;
    h+=`<div class="mb-m"><div class="txs tb mb-s">Scope</div><div class="fg">
      <div class="ch-tog${S.commsScope==='community'?' on':''}" data-action="comms-scope" data-scope="community"><div class="tog-dot"></div><span class="txs">Community</span></div>
      <div class="ch-tog${S.commsScope==='unit'?' on':''}" data-action="comms-scope" data-scope="unit"><div class="tog-dot"></div><span class="txs">Specific Unit</span></div>
    </div></div>`;
    h+=`<div class="mb-m"><div class="txs tb mb-s">Channels</div><div class="fg">
      ${['announce','email','mail'].map(ch=>`<div class="ch-tog${S.commsChannels.has(ch)?' on':''}" data-action="toggle-channel" data-channel="${ch}"><div class="tog-dot"></div><span class="txs">${{announce:'Announce',email:'Email',mail:'Mail'}[ch]}</span></div>`).join('')}
    </div></div>`;
    if(S.commsChannels.has('mail')){
      h+=`<div class="card-flat mb-m" style="background:var(--amber-50)"><div class="txs tb" style="color:var(--amber-700)">Mail Delivery Options</div><div class="fg mt-s">
        ${[{id:'first-class',label:'First Class',price:'$1.20'},{id:'certified',label:'Certified',price:'$4.85'},{id:'certified-err',label:'Certified + ERR',price:'$8.50'}].map(m=>`<div class="ch-tog${S.mailMethod===m.id?' on':''}" data-action="mail-method" data-method="${m.id}" style="flex:1"><div class="tog-dot"></div><div><div class="txs tb">${m.label}</div><div class="txs tm">${m.price}/letter</div></div></div>`).join('')}
      </div></div>`;
    }
    h+=`<div class="mb-m"><div class="txs tb mb-s">Priority</div><div class="fg">
      ${['normal','important','urgent'].map(p=>`<div class="ch-tog${S.commsPriority===p?' on':''}" data-action="comms-priority" data-priority="${p}"><div class="tog-dot"></div><span class="txs" style="text-transform:capitalize">${p}</span></div>`).join('')}
    </div></div>`;
    h+=`<div class="mb-m"><textarea rows="4" placeholder="Write your message..." style="width:100%;padding:12px;border:1px solid var(--ink-200);border-radius:8px"></textarea></div>`;
    h+=`<button class="btn btn-primary">Send Communication</button>`;
  } else if(S.commsSub==='templates'){
    h+=`<div class="grid-2"><div>
      <div class="txs tb mb-s">Categories</div>
      ${D.templateCats.map(c=>`<div class="tpl-cat mb-s${S.templateCat===c?' active':''}" data-action="template-cat" data-cat="${c}">${c}</div>`).join('')}
    </div><div>
      <div class="txs tb mb-s">${S.templateCat} Templates</div>
      ${(D.templates[S.templateCat]||[]).map(t=>`<div class="card-flat mb-s" style="cursor:pointer"><div class="ts tb">${t}</div><div class="txs tm">Click to use this template</div></div>`).join('')}
    </div></div>`;
  } else if(S.commsSub==='announcements'){
    h+=`<div class="stitle">Community Announcements</div>`;
    h+=[{title:'Pool Closing for Winter',date:'Oct 10',priority:'normal'},{title:'Holiday Decoration Guidelines',date:'Oct 8',priority:'normal'},{title:'Emergency Water Shutoff - Oct 5',date:'Oct 4',priority:'urgent'}].map(a=>`<div class="card-flat mb-s"><div class="fb"><div><div class="tb">${a.title}</div><div class="txs tm">Posted ${a.date}</div></div><span class="pill ${a.priority==='urgent'?'pill-red':'pill-ink'}">${a.priority}</span></div></div>`).join('');
  } else {
    h+=`<div class="stitle">Communication History</div>`;
    h+=[{title:'Assessment Late Notice - Unit 4A',date:'Oct 12',channels:['Email','Certified Mail'],status:'Delivered'},{title:'Board Meeting Notice',date:'Oct 8',channels:['Announce','Email'],status:'Delivered'},{title:'Pool Closing Notice',date:'Oct 5',channels:['Announce','Email'],status:'Delivered'},{title:'Rule Violation Warning - Unit 11C',date:'Sep 28',channels:['Email','First Class Mail'],status:'Delivered'}].map(c=>`<div class="card-flat mb-s"><div class="fb"><div><div class="ts tb">${c.title}</div><div class="txs tm">${c.date}</div></div><div class="fg">${c.channels.map(ch=>`<span class="pill pill-ink">${ch}</span>`).join('')}<span class="pill pill-sage">${c.status}</span></div></div></div>`).join('');
  }
  return h;
}

/* ===== BUILDING VIEW ===== */
function renderBuilding(){
  let html=rHeader(D.building.name,D.building.address,[{lb:'Health',val:D.building.healthGrade,sm:'Building grade'},{lb:'Units',val:D.building.units,sm:'Total units'},{lb:'Assets',val:D.assets.length,sm:'tracked'},{lb:'Insurance',val:D.insurance.length,sm:'policies'}]);
  html+=rTabs('building',[{id:'overview',label:'Overview'},{id:'people',label:'People'},{id:'assets',label:'Assets'},{id:'insurance',label:'Insurance'},{id:'documents',label:'Documents'},{id:'units',label:'Units'},{id:'comms',label:'Comms'}]);
  html+=`<div class="content">${({overview:rBldgOverview,people:rBldgPeople,assets:rBldgAssets,insurance:rBldgInsurance,documents:rBldgDocs,units:rBldgUnits,comms:rBldgComms}[S.tabs.building]||rBldgOverview)()}</div>`;
  return html;
}
function rBldgOverview(){
  let h=`<div class="grid-2 mb-m">
    <div class="card-flat"><div class="fb"><div class="tb mb-s">Building Details</div><button class="btn btn-sm btn-outline" data-action="show-modal" data-modal="edit-building">Edit</button></div><div class="txs"><div class="mb-s"><span class="tm">Address:</span> ${D.building.address}</div><div class="mb-s"><span class="tm">Year Built:</span> ${D.building.yearBuilt}</div><div class="mb-s"><span class="tm">Total Units:</span> ${D.building.units}</div><div><span class="tm">Health Grade:</span> <span class="tb">${D.building.healthGrade}</span></div></div></div>
    <div class="card-flat"><div class="tb mb-s">Amenities</div>${D.building.amenities.map(a=>`<div class="txs" style="padding:3px 0">&#10003; ${a}</div>`).join('')}</div>
  </div>`;
  h+=`<div class="card-flat mb-m"><div class="tb mb-s">Property Info</div><div class="grid-3"><div><div class="txs tm">Type</div><div class="ts">Condominium</div></div><div><div class="txs tm">Stories</div><div class="ts">4 floors</div></div><div><div class="txs tm">Parking</div><div class="ts">Underground garage</div></div></div></div>`;
  // Fee schedule
  h+=`<div class="card-flat mb-m"><div class="fb"><div class="tb mb-s">Fee Schedule</div><button class="btn btn-sm btn-outline" data-action="show-modal" data-modal="edit-fees">Edit</button></div>
    <div class="grid-3"><div><div class="txs tm">Base Monthly Fee</div><div class="ts tb">$${D.feeSchedule.baseFee}</div></div><div><div class="txs tm">Late Fee</div><div class="ts tb">$${D.feeSchedule.lateFeeAmount}</div></div><div><div class="txs tm">Grace Period</div><div class="ts tb">${D.feeSchedule.graceDays} days</div></div></div>
  </div>`;
  // Upcoming maintenance
  const upcomingMaint=D.assets.flatMap(a=>a.maintenance.map(m=>({...m,assetName:a.name}))).filter(m=>m.status==='Upcoming'||m.status==='On Schedule').slice(0,4);
  if(upcomingMaint.length){
    h+=`<div class="card-flat"><div class="tb mb-s">Upcoming Maintenance</div>${upcomingMaint.map(m=>`<div class="fb" style="padding:6px 0;border-bottom:1px solid var(--ink-50)"><div><div class="ts">${m.task}</div><div class="txs tm">${m.assetName} &middot; ${m.vendor}</div></div><div class="fg"><span class="txs tm">${m.nextDue}</span><span class="pill ${m.status==='Upcoming'?'pill-amber':'pill-sage'}">${m.status}</span></div></div>`).join('')}</div>`;
  }
  return h;
}
function rBldgPeople(){
  let h=`<div class="fb mb-s"><span class="stitle" style="margin-bottom:0">Board Members</span><button class="btn btn-sm btn-outline" data-action="show-modal" data-modal="add-board-member">+ Add Member</button></div>`;
  h+=D.boardMembers.map(m=>`<div class="card-flat mb-s"><div class="fb"><div class="fg"><div class="avatar" style="width:38px;height:38px;font-size:.75rem">${m.name.split(' ').map(n=>n[0]).join('')}</div><div><div class="ts tb">${m.name}</div><div class="txs tm">${m.role} &middot; ${m.email}</div></div></div><div class="fg"><span class="pill pill-ink">Term: ${m.term}</span><button class="btn btn-sm btn-outline" data-action="show-modal" data-modal="edit-person">Edit</button></div></div></div>`).join('');
  h+=`<div class="fb mt-m mb-s"><span class="stitle" style="margin-bottom:0">Management</span><button class="btn btn-sm btn-outline" data-action="show-modal" data-modal="edit-person">Edit</button></div><div class="card-flat mb-s"><div class="tb">ProManage HOA Services</div><div class="txs tm">Contact: Alex Rivera &middot; alex@promanage.com &middot; (503) 555-0100</div><div class="txs tm">Emergency: (503) 555-0199</div></div>`;
  h+=`<div class="fb mt-m mb-s"><span class="stitle" style="margin-bottom:0">Vendors</span><button class="btn btn-sm btn-outline" data-action="show-modal" data-modal="add-vendor">+ Add Vendor</button></div>`;
  h+=[{name:'GreenCo Landscaping',service:'Landscaping',status:'Active',contract:'Jan-Dec 2026'},{name:'ClearView Cleaning',service:'Janitorial',status:'Active',contract:'Mar 2026-Mar 2027'},{name:'Pacific Plumbing',service:'Plumbing',status:'On-call',contract:'Ongoing'},{name:'Cascade Elevators',service:'Elevator Maintenance',status:'Active',contract:'Jul 2025-Jul 2027'}].map(v=>`<div class="card-flat mb-s"><div class="fb"><div><div class="ts tb">${v.name}</div><div class="txs tm">${v.service} &middot; Contract: ${v.contract}</div></div><div class="fg"><span class="pill pill-sage">${v.status}</span><button class="btn btn-sm btn-outline" data-action="show-modal" data-modal="edit-person">Edit</button></div></div></div>`).join('');
  h+=`<div class="fb mt-m mb-s"><span class="stitle" style="margin-bottom:0">Legal Counsel</span><button class="btn btn-sm btn-outline" data-action="show-modal" data-modal="add-counsel">+ Add Counsel</button></div><div class="card-flat"><div class="fb"><div><div class="tb">Morrison & Associates</div><div class="txs tm">HOA Law &middot; Lisa Morrison, Esq. &middot; (503) 555-0200</div></div><button class="btn btn-sm btn-outline" data-action="show-modal" data-modal="edit-person">Edit</button></div></div>`;
  return h;
}
function rBldgAssets(){
  if(S.assetDetail)return rAssetDetail();
  // Condition distribution
  const conds={Excellent:0,Good:0,Fair:0,Poor:0,Critical:0};
  D.assets.forEach(a=>conds[a.condition]=(conds[a.condition]||0)+1);
  let h=`<div class="fb mb-m"><span class="tb">Building Assets</span><button class="btn btn-primary btn-sm" data-action="show-modal" data-modal="add-asset">+ Add Asset</button></div>`;
  h+=`<div class="grid-2 mb-m" style="grid-template-columns:repeat(5,1fr)">
    ${Object.entries(conds).map(([k,v])=>{
      const cls=k==='Excellent'?'var(--sage-700)':k==='Good'?'var(--sage-500)':k==='Fair'?'var(--amber-700)':k==='Poor'?'var(--accent-500)':'var(--accent-700)';
      return `<div class="card-flat" style="text-align:center;padding:8px"><div class="tb" style="font-size:1.1rem;color:${cls}">${v}</div><div class="txs tm">${k}</div></div>`;
    }).join('')}
  </div>`;
  h+=`<div class="stagger-in">${D.assets.map(a=>{
    const condPct=a.condition==='Excellent'?100:a.condition==='Good'?75:a.condition==='Fair'?50:a.condition==='Poor'?25:10;
    const condColor=a.condition==='Excellent'?'var(--sage-500)':a.condition==='Good'?'var(--sage-500)':a.condition==='Fair'?'var(--amber-500)':'var(--accent-500)';
    return `<div class="card mb-s" style="cursor:pointer" data-action="open-asset" data-id="${a.id}">
      <div style="display:flex;gap:14px;align-items:center">
        ${renderRadial(condPct,48,condColor,a.condition.charAt(0))}
        <div style="flex:1"><div class="fg"><span class="pill pill-ink">${a.category}</span></div><div class="tb mt-s">${a.name}</div><div class="txs tm">${a.location} &middot; Installed ${a.installed}</div></div><span style="color:var(--ink-300)">&rsaquo;</span>
      </div>
      ${a.remainingLife<=1?`<div class="alert alert-amber mt-s" style="padding:6px 10px"><span class="txs">&#9888; Replacement due ${a.remainingLife<=0?'now':'within 1 year'} &middot; Est. cost: $${a.replacementCost.toLocaleString()}</span></div>`:''}
    </div>`;
  }).join('')}</div>`;
  return h;
}
function rAssetDetail(){
  const a=D.assets.find(x=>x.id===S.assetDetail);
  if(!a){S.assetDetail=null;return rBldgAssets();}
  const condCls=a.condition==='Excellent'?'pill-sage':a.condition==='Good'?'pill-sage':a.condition==='Fair'?'pill-amber':'pill-red';
  let h=`<button class="btn btn-outline btn-sm mb-m" data-action="back-from-asset">&larr; Back to Assets</button>`;
  h+=`<div class="fb mb-m"><div><div class="fg"><span class="pill pill-ink">${a.category}</span><span class="pill ${condCls}">${a.condition}</span></div><div class="tb mt-s" style="font-size:1.2rem">${a.name}</div><div class="txs tm">${a.location}</div></div></div>`;
  h+=`<div class="grid-2 mb-m" style="grid-template-columns:repeat(3,1fr)">
    <div class="card-flat" style="text-align:center"><div class="txs tm">Original Cost</div><div class="ts tb">$${a.originalCost.toLocaleString()}</div></div>
    <div class="card-flat" style="text-align:center"><div class="txs tm">Replacement Cost</div><div class="ts tb">$${a.replacementCost.toLocaleString()}</div></div>
    <div class="card-flat" style="text-align:center"><div class="txs tm">Annual Maintenance</div><div class="ts tb">$${a.annualMaint.toLocaleString()}</div></div>
  </div>`;
  h+=`<div class="grid-2 mb-m">
    <div class="card-flat"><div class="txs tm">Installed</div><div class="ts tb">${a.installed}</div></div>
    <div class="card-flat"><div class="txs tm">Useful Life</div><div class="ts tb">${a.usefulLife} years (${a.remainingLife} remaining)</div><div class="pbar mt-s"><div class="fill ${a.remainingLife<=2?'fill-red':a.remainingLife<=5?'fill-amber':'fill-sage'}" style="width:${Math.max(0,a.remainingLife/a.usefulLife*100)}%"></div></div></div>
  </div>`;
  h+=`<div class="card-flat mb-m"><div class="txs tm">Last Condition Assessment</div><div class="ts">${a.lastAssessed} &middot; Condition: <span class="tb">${a.condition}</span></div></div>`;
  // Maintenance schedule
  if(a.maintenance.length){
    h+=`<div class="stitle">Maintenance Schedule</div>`;
    h+=a.maintenance.map(m=>`<div class="card-flat mb-s"><div class="fb"><div><div class="ts tb">${m.task}</div><div class="txs tm">${m.frequency} &middot; Vendor: ${m.vendor}</div></div><div class="fg"><span class="txs tm">Next: ${m.nextDue}</span><span class="pill ${m.status==='Overdue'?'pill-red':m.status==='Upcoming'?'pill-amber':'pill-sage'}">${m.status}</span></div></div></div>`).join('');
  }
  return h;
}
function rBldgInsurance(){
  const expSoon=D.insurance.filter(i=>i.daysLeft<=60);
  let h=`<div class="fb mb-m"><span class="tb">Insurance Policies</span><button class="btn btn-sm btn-outline" data-action="show-modal" data-modal="add-insurance">+ Add Policy</button></div>`;
  if(expSoon.length){
    h+=`<div class="alert alert-amber mb-m"><span>&#9888;</span><div><strong>${expSoon.length} policy(ies) expiring within 60 days.</strong> Review and renew.</div></div>`;
  }
  h+=D.insurance.map(i=>{
    const urgCls=i.daysLeft<=14?'pill-red':i.daysLeft<=60?'pill-amber':'pill-sage';
    return `<div class="card-flat mb-s">
      <div class="fb"><div><div class="tb">${i.type}</div><div class="txs tm">${i.carrier} &middot; Policy: ${i.policyNum}</div></div><span class="pill ${urgCls}">${i.daysLeft<=0?'Expired':i.daysLeft+' days left'}</span></div>
      <div class="grid-2 mt-s" style="grid-template-columns:repeat(3,1fr)">
        <div><div class="txs tm">Coverage</div><div class="ts tb">$${(i.coverage/1000000).toFixed(i.coverage>=1000000?0:1)}${i.coverage>=1000000?'M':'K'}</div></div>
        <div><div class="txs tm">Premium</div><div class="ts tb">$${i.premium.toLocaleString()}/yr</div></div>
        <div><div class="txs tm">Expiry</div><div class="ts tb">${i.expiry}</div></div>
      </div>
    </div>`;
  }).join('');
  return h;
}
function rBldgDocs(){
  const docs=[{name:'Bylaws',date:'Amended Jan 2024',type:'Governing',status:'Current'},{name:'CC&Rs (Declaration)',date:'Recorded 1998, Amended 2022',type:'Governing',status:'Current'},{name:'Rules & Regulations',date:'Updated Mar 2026',type:'Governing',status:'Current'},{name:'D&O Insurance Policy',date:'Expires Oct 31, 2026',type:'Insurance',status:'Review Due'},{name:'General Liability Policy',date:'Renewed Aug 2026',type:'Insurance',status:'Current'},{name:'Reserve Study',date:'Completed Dec 2023',type:'Financial',status:'Review Due'},{name:'2026 Annual Budget',date:'Adopted Nov 2025',type:'Financial',status:'Current'},{name:'Annual Meeting Minutes',date:'Nov 2025',type:'Minutes',status:'Current'}];
  let h=`<div class="fb mb-m"><span class="stitle" style="margin-bottom:0">Documents Library</span><button class="btn btn-sm btn-outline" data-action="show-modal" data-modal="upload-document">+ Upload Document</button></div>`;
  h+=docs.map(d=>{
    const stCls=d.status==='Current'?'pill-sage':d.status==='Review Due'?'pill-amber':'pill-ink';
    return `<div class="card-flat mb-s"><div class="fb"><div class="fg"><span style="font-size:1.2rem">&#128196;</span><div><div class="ts tb">${d.name}</div><div class="txs tm">${d.date}</div></div></div><div class="fg"><span class="pill ${stCls}">${d.status}</span><span class="pill pill-ink">${d.type}</span></div></div></div>`;
  }).join('');
  return h;
}
function rBldgUnits(){
  let h=`<div class="fb mb-m"><span class="tb">${D.units.length} Units</span><input type="text" placeholder="Search units..." style="padding:6px 12px;border:1px solid var(--ink-200);border-radius:6px;font-size:.82rem"></div>`;
  h+=`<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px">`;
  h+=D.units.map(u=>{
    const stCls=u.status==='Current'?'pill-sage':u.status==='Delinquent'?'pill-red':u.status==='Past Due'?'pill-amber':'pill-mist';
    const hasDetail=D.unitDetails[u.num];
    return `<div class="card-flat" style="padding:12px;${hasDetail?'cursor:pointer':''}" ${hasDetail?`data-action="open-unit" data-unit="${u.num}"`:''}><div class="fb"><span class="tb">${u.num}</span><span class="pill ${stCls}" style="font-size:.6rem">${u.status}</span></div><div class="txs mt-s">${u.owner}</div><div class="txs tm">${u.fee}/mo</div></div>`;
  }).join('');
  h+=`</div>`;
  return h;
}
function rBldgComms(){
  let h=`<div class="fb mb-m"><span class="stitle" style="margin-bottom:0">Community Room</span><button class="btn btn-sm btn-outline" data-action="show-modal" data-modal="create-announcement">+ Create Announcement</button></div>`;
  h+=`<div class="txs tm mb-m">Announcements visible to all residents</div>`;
  h+=[{title:'Pool Closing for Winter Season',date:'Oct 10, 2026',body:'The pool and hot tub will be closed for winter maintenance beginning November 1st. Expected reopening: April 2027.',priority:'normal'},
     {title:'Holiday Decoration Guidelines',date:'Oct 8, 2026',body:'Please review the holiday decoration policy. Decorations may be displayed Nov 15 - Jan 15. No items may be attached to building exterior.',priority:'normal'},
     {title:'Annual Meeting - November 15',date:'Oct 5, 2026',body:'The annual owners meeting will be held November 15 at 6:30 PM in the Community Room. Board elections will take place.',priority:'important'}
    ].map(a=>`<div class="card-flat mb-s"><div class="fb"><div class="tb">${a.title}</div><span class="pill ${a.priority==='urgent'?'pill-red':a.priority==='important'?'pill-amber':'pill-ink'}">${a.priority}</span></div><div class="txs tm mb-s">${a.date}</div><div class="ts">${a.body}</div></div>`).join('');
  return h;
}

/* ===== EVENT DELEGATION ===== */
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-action]');
  if(!el)return;
  // A click inside a dialog panel must not reach the backdrop behind it
  // (this replaces the inline onclick="event.stopPropagation()" on the panel).
  const panel=e.target.closest('[data-stop-click]');
  if(panel&&!panel.contains(el))return;
  const action=el.dataset.action;
  if(action==='nav'){
    const view=el.dataset.view;
    const tab=el.dataset.tab;
    navigate(view,tab);
    const nl=document.getElementById('navLinks');
    if(nl)nl.classList.remove('open');
  }
  else if(action==='tab'){S.tabs[el.dataset.view]=el.dataset.tab;render();}
  else if(action==='toggle-menu'){document.getElementById('navLinks').classList.toggle('open');}
  else if(action==='expand'){
    const id=el.dataset.id;
    S.expanded.has(id)?S.expanded.delete(id):S.expanded.add(id);
    render();
  }
  else if(action==='check-step'){
    const id=el.dataset.id;
    const wasChecked=S.checked.has(id);
    wasChecked?S.checked.delete(id):S.checked.add(id);
    render();
    // Check if all case steps are done
    if(!wasChecked&&S.caseDetail){
      const allDone=S.caseDetail.phases.every(p=>p.steps.every(s=>S.checked.has(s.id)));
      if(allDone)setTimeout(()=>fireConfetti(el),200);
    }
  }
  else if(action==='close-case'){
    fireConfetti(el);
    S.caseDetail=null;
    render();
  }
  else if(action==='check-cl-step'){
    const id=el.dataset.id;
    const wasChecked=S.checkedSteps.has(id);
    wasChecked?S.checkedSteps.delete(id):S.checkedSteps.add(id);
    render();
    // Check if checklist item is now 100% complete - fire confetti
    if(!wasChecked){
      const itemId=id.split('-s')[0];
      const item=D.checklist.find(c=>c.id===itemId);
      if(item){
        const allDone=item.steps.every((_,i)=>S.checkedSteps.has(itemId+'-s'+i));
        if(allDone)fireConfetti(el);
      }
      // Check if ALL checklist items are done
      const totalDone=D.checklist.filter(c=>c.status==='done').length;
      const stepsAllDone=D.checklist.every(c=>c.steps.every((_,i)=>S.checkedSteps.has(c.id+'-s'+i))||c.status==='done');
      if(stepsAllDone&&totalDone>0)fireConfetti(el);
    }
  }
  else if(action==='vote'){
    S.spendingVotes[el.dataset.id]=el.dataset.choice;
    render();
  }
  else if(action==='spending-sub'){S.spendingSub=el.dataset.sub;render();}
  else if(action==='ledger-sub'){S.ledgerSub=el.dataset.sub;render();}
  else if(action==='open-unit'){S.unitDetail=el.dataset.unit;render();window.scrollTo(0,0);}
  else if(action==='back-from-unit'){S.unitDetail=null;render();}
  else if(action==='advance-wo'){
    const wo=D.workOrders.find(w=>w.id===el.dataset.id);
    if(wo&&wo.currentStep<wo.lifecycle.length-1){
      wo.currentStep++;
      wo.status=['draft','approved','invoiced','paid','gl_posted'][wo.currentStep];
      if(wo.status==='paid')setTimeout(()=>fireConfetti(el),200);
    }
    render();
  }
  else if(action==='send-invoice'){const inv=D.unitInvoices.find(i=>i.id===el.dataset.id);if(inv)inv.status='sent';render();}
  else if(action==='pay-invoice'){const inv=D.unitInvoices.find(i=>i.id===el.dataset.id);if(inv){inv.status='paid';setTimeout(()=>fireConfetti(el),200);}render();}
  else if(action==='show-report'){
    const rpt=el.dataset.report;
    let body='';
    if(rpt==='income'){
      const income=D.chartOfAccounts.filter(a=>a.type==='Income');
      const expenses=D.chartOfAccounts.filter(a=>a.type==='Expense');
      const totalInc=income.reduce((s,a)=>s+a.balance,0);
      const totalExp=expenses.reduce((s,a)=>s+a.balance,0);
      body=`<h3 class="mb-m">Income Statement (YTD)</h3>
        <div class="tb mb-s">Revenue</div>${income.map(a=>`<div class="fb txs" style="padding:4px 0"><span>${a.name}</span><span>$${a.balance.toLocaleString()}</span></div>`).join('')}
        <div class="fb tb mt-s" style="border-top:1px solid var(--ink-200);padding-top:8px"><span>Total Revenue</span><span style="color:var(--sage-700)">$${totalInc.toLocaleString()}</span></div>
        <div class="tb mb-s mt-m">Expenses</div>${expenses.map(a=>`<div class="fb txs" style="padding:4px 0"><span>${a.name}</span><span>$${a.balance.toLocaleString()}</span></div>`).join('')}
        <div class="fb tb mt-s" style="border-top:1px solid var(--ink-200);padding-top:8px"><span>Total Expenses</span><span style="color:var(--accent-700)">$${totalExp.toLocaleString()}</span></div>
        <div class="fb tb mt-m" style="border-top:2px solid var(--ink-300);padding-top:8px;font-size:1.1rem"><span>Net Income</span><span style="color:${totalInc-totalExp>=0?'var(--sage-700)':'var(--accent-700)'}">$${(totalInc-totalExp).toLocaleString()}</span></div>`;
    } else if(rpt==='balance'){
      const assets=D.chartOfAccounts.filter(a=>a.type==='Asset');
      const liabs=D.chartOfAccounts.filter(a=>a.type==='Liability');
      const equity=D.chartOfAccounts.filter(a=>a.type==='Equity');
      body=`<h3 class="mb-m">Balance Sheet</h3>
        <div class="tb mb-s">Assets</div>${assets.map(a=>`<div class="fb txs" style="padding:4px 0"><span>${a.name}</span><span>$${a.balance.toLocaleString()}</span></div>`).join('')}
        <div class="fb tb mt-s" style="border-top:1px solid var(--ink-200);padding-top:8px"><span>Total Assets</span><span>$${assets.reduce((s,a)=>s+a.balance,0).toLocaleString()}</span></div>
        <div class="tb mb-s mt-m">Liabilities</div>${liabs.map(a=>`<div class="fb txs" style="padding:4px 0"><span>${a.name}</span><span>$${a.balance.toLocaleString()}</span></div>`).join('')}
        <div class="fb tb mt-s" style="border-top:1px solid var(--ink-200);padding-top:8px"><span>Total Liabilities</span><span>$${liabs.reduce((s,a)=>s+a.balance,0).toLocaleString()}</span></div>
        <div class="tb mb-s mt-m">Equity</div>${equity.map(a=>`<div class="fb txs" style="padding:4px 0"><span>${a.name}</span><span>$${a.balance.toLocaleString()}</span></div>`).join('')}`;
    } else {
      const aging=[{label:'Current (< 30 days)',units:D.delinquents.filter(d=>d.days<30)},{label:'30-59 Days',units:D.delinquents.filter(d=>d.days>=30&&d.days<60)},{label:'60-89 Days',units:D.delinquents.filter(d=>d.days>=60&&d.days<90)},{label:'90+ Days',units:D.delinquents.filter(d=>d.days>=90)}];
      body=`<h3 class="mb-m">Delinquency Report</h3>${aging.map(a=>`<div class="mb-m"><div class="tb">${a.label}</div>${a.units.length?a.units.map(u=>`<div class="fb txs" style="padding:4px 0"><span>Unit ${u.unit} - ${u.name}</span><span class="tb">${u.owed} (${u.days} days)</span></div>`).join(''):'<div class="txs tm">None</div>'}</div>`).join('')}
        <div class="fb tb mt-m" style="border-top:2px solid var(--ink-300);padding-top:8px"><span>Total Outstanding</span><span style="color:var(--accent-700)">$${D.delinquents.reduce((s,d)=>s+parseInt(d.owed.replace(/[$,]/g,'')),0).toLocaleString()}</span></div>`;
    }
    $('wizard').innerHTML=`<div class="wiz-ov" data-action="close-modal"><div class="wiz-panel" data-stop-click><div class="fb mb-m"><div></div><button data-action="close-modal" style="font-size:1.2rem;color:var(--ink-400)">&times;</button></div>${body}</div></div>`;
  }
  else if(action==='show-modal'){
    const modal=el.dataset.modal;
    let body='';
    if(modal==='create-wo'){
      body=`<h3 class="mb-m">Create Work Order</h3><div style="display:flex;flex-direction:column;gap:12px">
        <div><label class="txs tb">Title</label><input type="text" placeholder="e.g. Elevator Repair" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Vendor</label><select style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"><option>Select vendor...</option><option>GreenCo Landscaping</option><option>ClearView Cleaning</option><option>Pacific Plumbing</option><option>Cascade Elevators</option><option>Other</option></select></div>
        <div><label class="txs tb">Amount</label><input type="text" placeholder="$0.00" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">GL Account</label><select style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px">${D.chartOfAccounts.filter(a=>a.type==='Expense').map(a=>`<option>${a.num} - ${a.name}</option>`).join('')}</select></div>
        <div><label class="txs tb">Description</label><textarea rows="2" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></textarea></div>
        <div><label class="txs tb">Link to Case (optional)</label><select style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"><option>None</option>${D.cases.map(c=>`<option>${c.id} - ${c.title}</option>`).join('')}</select></div>
        <button class="btn btn-primary" data-action="close-modal" style="width:100%;justify-content:center">Create Work Order</button>
      </div>`;
    } else if(modal==='create-invoice'){
      body=`<h3 class="mb-m">Create Invoice</h3><div style="display:flex;flex-direction:column;gap:12px">
        <div><label class="txs tb">Unit</label><select style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"><option>All Units</option>${D.units.map(u=>`<option>${u.num} - ${u.owner}</option>`).join('')}</select></div>
        <div><label class="txs tb">Type</label><select style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"><option>Monthly Assessment</option><option>Late Fee</option><option>Special Assessment</option><option>Amenity Fee</option></select></div>
        <div><label class="txs tb">Amount</label><input type="text" placeholder="$0.00" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Description</label><input type="text" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <button class="btn btn-primary" data-action="close-modal" style="width:100%;justify-content:center">Create Invoice</button>
      </div>`;
    } else if(modal==='create-spending'){
      body=`<h3 class="mb-m">Request Spending Approval</h3><div style="display:flex;flex-direction:column;gap:12px">
        <div><label class="txs tb">Title</label><input type="text" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div class="grid-2"><div><label class="txs tb">Amount</label><input type="text" placeholder="$0.00" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Priority</label><select style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"><option>Normal</option><option>Urgent</option></select></div></div>
        <div><label class="txs tb">Category</label><select style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"><option>Maintenance</option><option>Capital Improvement</option><option>Emergency Repair</option><option>Service Contract</option></select></div>
        <div><label class="txs tb">Vendor</label><input type="text" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Description</label><textarea rows="2" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></textarea></div>
        <div class="card-flat" style="background:var(--mist-50)"><div class="txs tb" style="color:var(--mist-700)">Funding Source Recommendation</div><div class="txs tm mt-s">The system will analyze available funding sources (Operating, Reserves, Special Assessment, Insurance, Loan) and recommend the best option based on amount and category.</div></div>
        <button class="btn btn-primary" data-action="close-modal" style="width:100%;justify-content:center">Submit for Board Vote</button>
      </div>`;
    } else if(modal==='record-payment'){
      body=`<h3 class="mb-m">Record Payment</h3><div style="display:flex;flex-direction:column;gap:12px">
        <div><label class="txs tb">Amount</label><input type="text" value="525.00" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Method</label><select style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"><option>ACH</option><option>Check</option><option>Credit Card</option><option>Cash</option></select></div>
        <div><label class="txs tb">Date</label><input type="date" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <button class="btn btn-primary" data-action="close-modal" style="width:100%;justify-content:center">Record Payment</button>
      </div>`;
    } else if(modal==='add-late-fee'){
      body=`<h3 class="mb-m">Add Late Fee</h3><div style="display:flex;flex-direction:column;gap:12px">
        <div><label class="txs tb">Amount</label><input type="text" value="50.00" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Reason</label><input type="text" value="Late payment - delinquency" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <button class="btn btn-primary" data-action="close-modal" style="width:100%;justify-content:center">Add Late Fee</button>
      </div>`;
    } else if(modal==='add-special-assessment'){
      body=`<h3 class="mb-m">Add Special Assessment</h3><div style="display:flex;flex-direction:column;gap:12px">
        <div><label class="txs tb">Amount</label><input type="text" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Reason</label><input type="text" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Due Date</label><input type="date" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <button class="btn btn-primary" data-action="close-modal" style="width:100%;justify-content:center">Add Special Assessment</button>
      </div>`;
    } else {
    if(modal==='create-meeting'){
      body=`<h3 class="mb-m">Schedule Meeting</h3><div style="display:flex;flex-direction:column;gap:12px">
        <div><label class="txs tb">Title</label><select style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"><option>Board Meeting</option><option>Annual Meeting</option><option>Special Meeting</option><option>Emergency Meeting</option></select></div>
        <div class="grid-2"><div><label class="txs tb">Date</label><input type="date" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Time</label><input type="time" value="19:00" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div></div>
        <div><label class="txs tb">Location</label><input type="text" value="Community Room" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Virtual Link (optional)</label><input type="text" placeholder="https://zoom.us/..." style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Agenda Items</label><textarea rows="3" placeholder="1. Call to Order\n2. ..." style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></textarea></div>
        <button class="btn btn-primary" data-action="close-modal" style="width:100%;justify-content:center">Schedule Meeting</button>
      </div>`;
    } else if(modal==='create-election'){
      body=`<h3 class="mb-m">Create Election</h3><div style="display:flex;flex-direction:column;gap:12px">
        <div><label class="txs tb">Title</label><input type="text" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Type</label><select style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"><option>Board Election</option><option>Budget Approval</option><option>Special Assessment</option><option>Bylaw Amendment</option><option>Rule Change</option><option>Meeting Motion</option><option>Other</option></select></div>
        <div><label class="txs tb">Description</label><textarea rows="2" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></textarea></div>
        <div class="grid-2"><div><label class="txs tb">Scheduled Close</label><input type="date" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Quorum Requirement (%)</label><input type="number" value="51" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div></div>
        <button class="btn btn-primary" data-action="close-modal" style="width:100%;justify-content:center">Create Election (Draft)</button>
      </div>`;
    } else if(modal==='add-ballot-item'){
      body=`<h3 class="mb-m">Add Ballot Item</h3><div style="display:flex;flex-direction:column;gap:12px">
        <div><label class="txs tb">Title</label><input type="text" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Type</label><select style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"><option>Yes/No</option><option>Multiple Candidates</option><option>Multiple Select</option></select></div>
        <div><label class="txs tb">Description</label><textarea rows="2" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></textarea></div>
        <div><label class="txs tb">Threshold (% to pass)</label><input type="number" value="51" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <button class="btn btn-primary" data-action="close-modal" style="width:100%;justify-content:center">Add Ballot Item</button>
      </div>`;
    } else if(modal==='record-meeting-vote'){
      body=`<h3 class="mb-m">Record Vote</h3><div style="display:flex;flex-direction:column;gap:12px">
        <div><label class="txs tb">Motion</label><input type="text" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div class="txs tb">Board Member Votes:</div>
        ${D.boardMembers.map(bm=>`<div class="fb card-flat" style="padding:8px 12px"><span class="ts">${bm.name}</span><div class="fg"><label class="txs"><input type="radio" name="vote-${bm.name}" value="yes"> Yes</label><label class="txs"><input type="radio" name="vote-${bm.name}" value="no"> No</label><label class="txs"><input type="radio" name="vote-${bm.name}" value="abstain"> Abstain</label></div></div>`).join('')}
        <button class="btn btn-primary" data-action="close-modal" style="width:100%;justify-content:center">Record Vote</button>
      </div>`;
    } else if(modal==='add-asset'){
      body=`<h3 class="mb-m">Add Asset</h3><div style="display:flex;flex-direction:column;gap:12px">
        <div><label class="txs tb">Name</label><input type="text" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Category</label><select style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"><option>Mechanical</option><option>Amenity</option><option>Safety</option><option>Technology</option><option>Common Area</option><option>Landscaping</option></select></div>
        <div><label class="txs tb">Condition</label><select style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"><option>Excellent</option><option>Good</option><option>Fair</option><option>Poor</option><option>Critical</option></select></div>
        <div class="grid-2"><div><label class="txs tb">Original Cost</label><input type="text" placeholder="$0" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Useful Life (years)</label><input type="number" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div></div>
        <div><label class="txs tb">Location</label><input type="text" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <button class="btn btn-primary" data-action="close-modal" style="width:100%;justify-content:center">Add Asset</button>
      </div>`;
    } else if(modal==='add-insurance'){
      body=`<h3 class="mb-m">Add Insurance Policy</h3><div style="display:flex;flex-direction:column;gap:12px">
        <div><label class="txs tb">Type</label><select style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"><option>D&O</option><option>General Liability</option><option>Property</option><option>Flood</option><option>Workers Comp</option><option>Umbrella</option></select></div>
        <div><label class="txs tb">Carrier</label><input type="text" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Policy Number</label><input type="text" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div class="grid-2"><div><label class="txs tb">Coverage Amount</label><input type="text" placeholder="$0" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Annual Premium</label><input type="text" placeholder="$0" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div></div>
        <div><label class="txs tb">Expiry Date</label><input type="date" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <button class="btn btn-primary" data-action="close-modal" style="width:100%;justify-content:center">Add Policy</button>
      </div>`;
    } else if(modal==='upload-document'){
      body=`<h3 class="mb-m">Upload Document</h3><div style="display:flex;flex-direction:column;gap:12px">
        <div><label class="txs tb">Document Type</label><select style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"><option>Bylaws</option><option>CC&Rs</option><option>Rules & Regulations</option><option>Amendment</option><option>Insurance Certificate</option><option>Financial Report</option><option>Meeting Minutes</option><option>Other</option></select></div>
        <div><label class="txs tb">Name</label><input type="text" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Status</label><select style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"><option>Current</option><option>Review Due</option><option>Archived</option></select></div>
        <div><label class="txs tb">Effective Date</label><input type="date" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div class="card-flat" style="text-align:center;padding:24px;border:2px dashed var(--ink-200);cursor:pointer"><div class="tm">&#128206; Click or drag file to upload (demo)</div></div>
        <button class="btn btn-primary" data-action="close-modal" style="width:100%;justify-content:center">Upload Document</button>
      </div>`;
    } else if(modal==='add-board-member'){
      body=`<h3 class="mb-m">Add Board Member</h3><div style="display:flex;flex-direction:column;gap:12px">
        <div><label class="txs tb">Name</label><input type="text" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Role</label><select style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"><option>President</option><option>Vice President</option><option>Treasurer</option><option>Secretary</option><option>Member at Large</option></select></div>
        <div class="grid-2"><div><label class="txs tb">Email</label><input type="email" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Phone</label><input type="tel" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div></div>
        <div class="grid-2"><div><label class="txs tb">Term Start</label><input type="date" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Term End</label><input type="date" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div></div>
        <button class="btn btn-primary" data-action="close-modal" style="width:100%;justify-content:center">Add Board Member</button>
      </div>`;
    } else if(modal==='add-vendor'){
      body=`<h3 class="mb-m">Add Vendor</h3><div style="display:flex;flex-direction:column;gap:12px">
        <div><label class="txs tb">Company Name</label><input type="text" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Service Type</label><input type="text" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div class="grid-2"><div><label class="txs tb">Contact Name</label><input type="text" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Phone</label><input type="tel" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div></div>
        <div><label class="txs tb">Email</label><input type="email" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div class="grid-2"><div><label class="txs tb">Contract Start</label><input type="date" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Contract End</label><input type="date" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div></div>
        <button class="btn btn-primary" data-action="close-modal" style="width:100%;justify-content:center">Add Vendor</button>
      </div>`;
    } else if(modal==='create-announcement'){
      body=`<h3 class="mb-m">Create Announcement</h3><div style="display:flex;flex-direction:column;gap:12px">
        <div><label class="txs tb">Title</label><input type="text" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Category</label><select style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"><option>General</option><option>Maintenance</option><option>Meeting</option><option>Safety</option><option>Social</option><option>Rules</option></select></div>
        <div><label class="txs tb">Priority</label><select style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"><option>Normal</option><option>Important</option><option>Urgent</option></select></div>
        <div><label class="txs tb">Body</label><textarea rows="4" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></textarea></div>
        <div class="fg"><label class="txs"><input type="checkbox"> Pin to top</label></div>
        <button class="btn btn-primary" data-action="close-modal" style="width:100%;justify-content:center">Post Announcement</button>
      </div>`;
    } else {
      body=`<h3 class="mb-m">Action</h3><div class="txs tm">This action has been recorded (demo).</div><button class="btn btn-outline mt-m" data-action="close-modal">Close</button>`;
    }
    }
    $('wizard').innerHTML=`<div class="wiz-ov" data-action="close-modal"><div class="wiz-panel" data-stop-click><div class="fb mb-m"><div></div><button data-action="close-modal" style="font-size:1.2rem;color:var(--ink-400)">&times;</button></div>${body}</div></div>`;
  }
  else if(action==='comms-sub'){S.commsSub=el.dataset.sub;render();}
  else if(action==='toggle-channel'){
    const ch=el.dataset.channel;
    S.commsChannels.has(ch)?S.commsChannels.delete(ch):S.commsChannels.add(ch);
    render();
  }
  else if(action==='comms-scope'){S.commsScope=el.dataset.scope;render();}
  else if(action==='comms-priority'){S.commsPriority=el.dataset.priority;render();}
  else if(action==='mail-method'){S.mailMethod=el.dataset.method;render();}
  else if(action==='template-cat'){S.templateCat=el.dataset.cat;render();}
  else if(action==='open-meeting'){S.meetingDetail=el.dataset.id;render();window.scrollTo(0,0);}
  else if(action==='back-from-meeting'){S.meetingDetail=null;render();}
  else if(action==='open-election'){S.electionDetail=el.dataset.id;render();window.scrollTo(0,0);}
  else if(action==='back-from-election'){S.electionDetail=null;render();}
  else if(action==='election-action'){
    const elec=D.elections.find(x=>x.id===el.dataset.id);
    if(elec){
      const act=el.dataset.act;
      if(act==='open')elec.status='open';
      else if(act==='close')elec.status='closed';
      else if(act==='certify'){elec.status='certified';setTimeout(()=>fireConfetti(el),200);}
    }
    render();
  }
  else if(action==='open-asset'){S.assetDetail=el.dataset.id;render();window.scrollTo(0,0);}
  else if(action==='back-from-asset'){S.assetDetail=null;render();}
  else if(action==='file-filing'){
    const f=D.filings.find(x=>x.id===el.dataset.id);
    if(f)f.status='filed';
    render();
  }
  else if(action==='approve-minutes'){
    const md=D.meetingDetails[S.meetingDetail];
    if(md){
      const a=md.minutesApprovals.find(x=>x.member===el.dataset.member);
      if(a)a.approved=true;
      const allApproved=md.minutesApprovals.every(x=>x.approved);
      if(allApproved)setTimeout(()=>fireConfetti(el),200);
    }
    render();
  }
  else if(action==='case-filter'){S.caseFilter=el.dataset.filter;render();}
  else if(action==='cl-filter'){S.clFilter=el.dataset.filter;render();}
  else if(action==='open-case'){
    S.caseDetail=D.caseDetail;
    render();
    window.scrollTo(0,0);
  }
  else if(action==='back-to-cases'){S.caseDetail=null;render();}
  else if(action==='demo-pay'){
    $('wizard').innerHTML=`<div class="wiz-ov" data-action="close-modal"><div class="wiz-panel" data-stop-click>
      <div class="fb mb-m"><h3>Make Payment</h3><button data-action="close-modal" style="font-size:1.2rem;color:var(--ink-400)">&times;</button></div>
      <div class="card-flat mb-m" style="background:var(--accent-50)"><div class="txs tm">Amount Due</div><div class="tb" style="font-size:1.5rem;color:var(--accent-700)">$2,100.00</div></div>
      <div style="display:flex;flex-direction:column;gap:12px">
        <div><label class="txs tb">Payment Amount</label><input type="text" value="2,100.00" style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"></div>
        <div><label class="txs tb">Payment Method</label><select style="width:100%;padding:8px 12px;border:1px solid var(--ink-200);border-radius:6px;margin-top:4px"><option>ACH / Bank Transfer</option><option>Credit Card</option><option>Check</option></select></div>
        <button class="btn btn-primary" data-action="close-modal" style="width:100%;justify-content:center">Submit Payment (Demo)</button>
      </div>
      <div class="txs tm mt-m" style="text-align:center">This is a prototype. No actual payment will be processed.</div>
    </div></div>`;
  }
  else if(action==='close-modal'){$('wizard').innerHTML='';}
  else if(action==='wizard-open'){S.wizard={step:1,group:null,situation:null,approach:'pre-legal',form:{}};renderWizard();}
  else if(action==='wizard-close'||action==='wizard-close-bg'){S.wizard=null;renderWizard();}
  else if(action==='wizard-group'){S.wizard.group=el.dataset.group;renderWizard();}
  else if(action==='wizard-situation'){S.wizard.situation=el.dataset.sit;renderWizard();}
  else if(action==='wizard-approach'){S.wizard.approach=el.dataset.approach;renderWizard();}
  else if(action==='wizard-next'){
    if(S.wizard.step===1&&!S.wizard.group)return;
    if(S.wizard.step===2&&!S.wizard.situation)return;
    if(S.wizard.step===3&&!S.wizard.approach)return;
    S.wizard.step++;
    renderWizard();
  }
  else if(action==='wizard-back'){S.wizard.step--;renderWizard();}
  else if(action==='wizard-create'){
    const newId='C-'+(D.cases.length+1).toString().padStart(3,'0');
    const appr=D.caseApproaches.find(a=>a.id===S.wizard.approach);
    D.cases.push({id:newId,title:S.wizard.situation||'New Case',group:D.caseCategories.find(g=>g.id===S.wizard.group)?.label||'',priority:'medium',status:'Open',step:1,totalSteps:4,approach:appr?appr.label:'Pre-Legal',assignee:'Jane Smith'});
    S.wizard=null;
    S.tabs.cases='open';
    render();
  }
});

/* ===== ROLE SWITCH ===== */
document.addEventListener('change',e=>{
  if(e.target.id==='roleSwitcher'){
    S.role=e.target.value;
    S.view='today';
    S.caseDetail=null;
    render();
  }
});

/* ===== INIT ===== */
render();
