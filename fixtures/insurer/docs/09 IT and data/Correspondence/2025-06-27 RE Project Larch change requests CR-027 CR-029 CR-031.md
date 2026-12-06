---
title: "RE: Project Larch - change requests CR-027, CR-029 and CR-031"
path: 09 IT and data/Correspondence/2025-06-27 RE Project Larch change requests CR-027 CR-029 CR-031.txt
render: txt
author: Saoirse Quigley, Programme Director, Project Larch
date: 2025-06-27
audience: Graham Pettigrew, Account Director, Tessellate Core Systems Ltd; Tomás Brannock, Chief Information Officer
facts:
  - projectLarch.bac
  - projectLarch.months.4
  - narrative.projectLarch.vendor
numbers:
  - "€1,300: Tessellate's day rate for change requests under the contract's rate card"
  - "€118,300: Tessellate's quotation for CR-027, rating adapter rework, 91 person-days at €1,300"
  - "91: person-days in Tessellate's quotation for CR-027"
  - "€36,400: the part of CR-027 accepted as a change, 28 person-days at €1,300 for the two items arising from the electric and hybrid rating factor"
  - "28: person-days for the two CR-027 items that are changes, Tessellate's own breakdown"
  - "€46,800: Tessellate's quotation for CR-031, the merged-output sample check in document production, 36 person-days at €1,300"
  - "€22,100: Tessellate's quotation for CR-029, carrying address status flags through the migration, 17 person-days at €1,300"
  - "€11,050: half of the CR-029 quotation"
  - "€410,000: the payment due on contract milestone M4, delivery of the rating adapter, from the payment schedule"
---
From: Graham Pettigrew <graham.pettigrew@tessellatecore.example>
To: Tomás Brannock <tomas.brannock@kestrelmoor.example>
Cc: Saoirse Quigley <saoirse.quigley@kestrelmoor.example>
Date: Fri, 27 Jun 2025 16:34:12 +0100
Subject: RE: Project Larch - change requests CR-027, CR-029 and CR-031

Tomás,

I have taken your note to our delivery director and our commercial team, and we can work with most of it.

- CR-027: agreed. Four items as defects at our cost; the two items from the electric and hybrid factor at €36,400. The adapter will be delivered on Monday 30 June. I accept that is ten weeks late and I am not going to argue the reasons on email.
- CR-031: agreed at €46,800, as a priority. Our document team starts on 21 July. I want to say that we think it is the right control. We have seen the breach report summary Saoirse shared, and we would rather build it now than after the first live renewal run.
- CR-029: we cannot do it at half. Our reading of the migration schedule has not changed. What I can offer is that we deliver it inside mock load 2 at the full €22,100, with no impact on the mock load date, and that we credit it against the next change request if our legal team concludes we were wrong on the schedule.
- M4: we would ask that the €410,000 is released on delivery, with the parity result as a condition of the final acceptance milestone instead. Withholding it against a test our adapter does not control entirely, because your rating tables are changing on 1 July, seems to us a stretch.

I would like the four of us, with your commercial lead, to meet in July to look at the change control process itself. Three disputes in a month is a sign it is not working for either side.

Regards,
Graham

Graham Pettigrew
Account Director, Tessellate Core Systems Ltd

-----Original Message-----
From: Tomás Brannock <tomas.brannock@kestrelmoor.example>
To: Graham Pettigrew <graham.pettigrew@tessellatecore.example>
Cc: Saoirse Quigley <saoirse.quigley@kestrelmoor.example>
Date: Wed, 25 Jun 2025 18:10:47 +0100
Subject: RE: Project Larch - change requests CR-027, CR-029 and CR-031

Graham,

I have read your note and Saoirse's analysis, and I want to settle these this week rather than spend July arguing about them. Our position:

1. CR-027, rating adapter. Of the six mapping differences in your change request, four are against the interface specification we both signed in November: the levy rounding, the discount order and the two factors mapped to the wrong fields. Those are defects and are fixed at Tessellate's cost. The other two arise from the electric and hybrid rating factor our pricing team added for 1 July, after the specification was signed. You are right that those are changes, and we will pay for them at your rate card: 28 person-days, €36,400, not the €118,300 quoted.
2. CR-031, merged-output sample check. This is a new requirement and we accept it as a change at €46,800. It is not optional. After this month I will not take a document production module live without a control that makes someone compare real pages with the policy record before a run is released. I need it in the release before go-live, and I need your team on it in July, not September.
3. CR-029, address status flags. Saoirse is right that a migration which drops records is not a complete migration; you are right that our extract specification described the exclusion. Both of us missed it. We will pay half, €11,050.
4. The adapter itself. It was due on 21 April. It is now promised for 30 June. Under the payment schedule the €410,000 for milestone M4 falls due on delivery of the adapter; we will pay it when the adapter passes its first parity run, not on the day it arrives.

The programme is already running at a cost performance index of 0.93 and a schedule performance index of 0.92 on the May figures, with the estimate at completion at 19,844 (€k) against a budget of 18,400. Both of us need the next three months to go better than the last three.

Tomás

-----Original Message-----
From: Saoirse Quigley <saoirse.quigley@kestrelmoor.example>
To: Tomás Brannock <tomas.brannock@kestrelmoor.example>
Date: Mon, 23 Jun 2025 20:02:35 +0100
Subject: FW: Project Larch - change requests CR-027, CR-029 and CR-031

Tomás,

Graham's reply is below. Before you answer him, my honest view, because I do not want us to win the argument on the parts where he is right.

CR-027. He is partly right. Of the six mapping differences, two come from the electric and hybrid factor Yusuf's team added for the July rate change, after the interface specification was signed. I did not know that when I wrote on Thursday; Yusuf confirmed it this afternoon. The other four (levy rounding, discount order and the two wrongly mapped factors) are plainly their errors against the signed specification. Tessellate's own breakdown puts the two changed items at 28 person-days of the 91 quoted. I would pay for those and not a day more.

CR-029. Our extract specification does say that records flagged gone-away are excluded. It says so because the extract was copied from the marketing address file, which is exactly the mistake that sent the June renewal notices to the wrong houses. We wrote it; they built to it. I would split it.

CR-031. Graham is right that it is new. I would pay it without a fight and spend our goodwill on the start date. If the sample check is not in the documents release, Nuala will not sign off go-live, and she would be right.

The adapter is the real problem. Ten weeks late, and every week is a week of parity testing we cannot do. I would use the milestone payment, not the change requests, as the lever.

Saoirse

-----Original Message-----
From: Graham Pettigrew <graham.pettigrew@tessellatecore.example>
To: Saoirse Quigley <saoirse.quigley@kestrelmoor.example>
Cc: Tomás Brannock <tomas.brannock@kestrelmoor.example>
Date: Mon, 23 Jun 2025 15:47:21 +0100
Subject: RE: Project Larch - change requests CR-027, CR-029 and CR-031

Saoirse,

Thank you for the detailed response. I am afraid we see all three differently.

CR-027: the rating interface has changed since sign-off. Our adapter team found new factors in the test feeds from your rating engine in May that were not in the specification. The contract is clear that changes to a signed interface are chargeable, and rework of the mapping is rework caused by that change. Our quotation of €118,300 stands.

CR-029: the migration specification says we migrate the records in your extract. Your extract excluded records with a gone-away flag. We migrated what we were given. Carrying the flag and the records through is new scope at €22,100.

CR-031: we understand why you want it, and we will build it, but it is new functionality at €46,800 and our document team is committed until September.

Regards,
Graham

-----Original Message-----
From: Saoirse Quigley <saoirse.quigley@kestrelmoor.example>
To: Graham Pettigrew <graham.pettigrew@tessellatecore.example>
Cc: Tomás Brannock <tomas.brannock@kestrelmoor.example>
Date: Thu, 19 Jun 2025 11:28:03 +0100
Subject: Project Larch - change requests CR-027, CR-029 and CR-031

Graham,

Our response to the three change requests on this week's log.

- CR-027, rating adapter rework. We do not accept this as a change. The mapping errors found in the first integration test are departures from the interface specification signed in November, and are defects. We expect them fixed at Tessellate's cost within the adapter delivery.
- CR-029, carrying address status flags through the migration. A migration that silently drops records is not a complete migration. We regard this as a defect.
- CR-031, sample check of merged output before a print run is released. We accept this is new, and we need it in the documents release. Please confirm the earliest start.

The adapter was due on 21 April. Please confirm the delivery date in writing.

Saoirse

Saoirse Quigley
Programme Director, Project Larch, Kestrelmoor Insurance DAC
