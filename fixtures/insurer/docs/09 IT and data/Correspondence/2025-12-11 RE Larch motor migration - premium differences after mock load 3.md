---
title: "RE: Larch motor migration - premium differences after mock load 3"
path: 09 IT and data/Correspondence/2025-12-11 RE Larch motor migration - premium differences after mock load 3.txt
render: txt
author: Saoirse Quigley, Programme Director, Project Larch
date: 2025-12-11
audience: Ultan Brereton, Data Migration Lead, Project Larch; Dr Yusuf Adeyemi, Head of Pricing
facts:
  - portfolios.2025.motor.policies
numbers:
  - "4,140: motor policies that failed validation in mock load 3, the migration board's report"
  - "202,360: motor policies loaded in mock load 3, 206,500 less 4,140"
  - "€1.00: the reconciliation tolerance on premium per policy, the same as the rating parity tolerance per quote"
  - "3,870: loaded motor policies whose loaded premium differs from the legacy premium by more than €1.00, Ultan Brereton's reconciliation"
  - "1.9%: 3,870 of 202,360"
  - "2,140: policies whose difference comes from the pro rata calculation of mid-term adjustments, the reconciliation"
  - "1,210: policies with protected no-claims discount whose add-on premium was loaded twice, the reconciliation"
  - "520: policies paying by instalments whose instalment charge was loaded as premium, the reconciliation"
  - "€38: the average overstatement on the 1,210 protected no-claims discount policies, the reconciliation"
  - "€9: the largest difference among the mid-term adjustment cases"
  - "0.1%: the cut-over criterion for records failing, Project Larch plan"
  - "202: 0.1% of 202,360, rounded down"
---
From: Saoirse Quigley <saoirse.quigley@kestrelmoor.example>
To: Ultan Brereton <ultan.brereton@kestrelmoor.example>; Yusuf Adeyemi <yusuf.adeyemi@kestrelmoor.example>
Date: Thu, 11 Dec 2025 18:03:27 +0000
Subject: RE: Larch motor migration - premium differences after mock load 3

Ultan, Yusuf,

Thank you both; I think we have it. Decisions, for the migration board minutes:

1. The premium of record for every migrated motor policy is the legacy premium for the term in force, to the cent. The migration does not reprice anyone. The first time Tessellate's cover premiums are priced by our rating engine is the first renewal after go-live.
2. Cover-level premiums are allocated from the legacy premium in proportion to the legacy cover premiums, with any rounding cent on the main cover, so that the covers always sum to the header.
3. The protected no-claims discount double load is a defect in Tessellate's product configuration. I have raised it as such with Graham Pettigrew today, for the January fix release. I am not paying for it.
4. Instalment charges come out of premium and load to the billing schema, where they belong.
5. Mid-term adjustments: legacy method kept for policies migrated mid-term, as Yusuf proposed, with Tessellate's method from the first renewal. Ultan, please write it into the migration specification so that nobody "fixes" it later.
6. The tolerance stays at €1.00 a policy. For mock load 4, premium breaks count as failures against the cut-over criterion of 0.1%, which on this load would be 202 policies.

I will report this at the Steering Committee on 18 December as part of the motor migration line: the reason the workstream is red is not only incomplete data.

Saoirse

-----Original Message-----
From: Yusuf Adeyemi <yusuf.adeyemi@kestrelmoor.example>
To: Ultan Brereton <ultan.brereton@kestrelmoor.example>; Saoirse Quigley <saoirse.quigley@kestrelmoor.example>
Date: Wed, 10 Dec 2025 09:44:51 +0000
Subject: RE: Larch motor migration - premium differences after mock load 3

Ultan, Saoirse,

Ultan's proposal is right and I support it. One addition on the mid-term adjustments.

For policies migrated in the middle of a term, the next adjustment should use the legacy method, because that is the method the customer's premium was calculated on. Switching method mid-term would move a refund by a few euro for reasons the customer could never be given. From the first renewal in Tessellate, the new method applies to new business and renewals alike, so nobody is treated differently from an equivalent new customer.

And the protected no-claims discount cases must be fixed before mock load 4, not tolerated. Overcharging 1,210 customers by an average of €38 at their next adjustment or cancellation is exactly what the Central Bank would call customer detriment, however it happened.

Yusuf

-----Original Message-----
From: Ultan Brereton <ultan.brereton@kestrelmoor.example>
To: Yusuf Adeyemi <yusuf.adeyemi@kestrelmoor.example>; Saoirse Quigley <saoirse.quigley@kestrelmoor.example>
Date: Tue, 9 Dec 2025 16:20:08 +0000
Subject: RE: Larch motor migration - premium differences after mock load 3

Yusuf, Saoirse,

I agree with Yusuf's principle, and it is easier to build than it sounds. The loader already has the legacy premium. What I propose:

- The header premium on the migrated version is the legacy premium, exactly. Not recalculated.
- The cover premiums are the legacy cover premiums, scaled so that they sum to the header; any rounding cent goes to the main cover. My script will re-derive the difference at cover level as well as header level, as it does for household.
- Instalment charges are taken out of premium and loaded to the billing schema.
- The protected no-claims discount needs a change in Tessellate's product configuration: today the add-on is both a separate cover and a factor in the base, which is why it loads twice. That is Tessellate's to fix, in my view, because our configuration specification shows it as a separate cover only.

That leaves the mid-term adjustment cases, where the difference is the pro rata method, not the data. I would like Yusuf to decide which method we use after go-live.

Ultan

-----Original Message-----
From: Saoirse Quigley <saoirse.quigley@kestrelmoor.example>
To: Ultan Brereton <ultan.brereton@kestrelmoor.example>; Yusuf Adeyemi <yusuf.adeyemi@kestrelmoor.example>
Date: Mon, 8 Dec 2025 08:31:40 +0000
Subject: RE: Larch motor migration - premium differences after mock load 3

Ultan, Yusuf,

I need to know two things before the Steering Committee: whether these can be fixed before mock load 4 in February, and whether any of them is a reason to doubt the June date.

The validation failures are already on the critical path. I do not want to find in May that we also have a premium problem nobody has priced.

Saoirse

-----Original Message-----
From: Yusuf Adeyemi <yusuf.adeyemi@kestrelmoor.example>
To: Ultan Brereton <ultan.brereton@kestrelmoor.example>
Cc: Saoirse Quigley <saoirse.quigley@kestrelmoor.example>
Date: Fri, 5 Dec 2025 11:12:35 +0000
Subject: RE: Larch motor migration - premium differences after mock load 3

Ultan,

Thank you. Before anyone decides how to fix these, one principle, because I think it settles most of them.

A migrated policy's premium is the premium the customer agreed to pay for the term in force. It is a contract, not a calculation. Tessellate should carry it as it is, to the cent. The rating engine prices the policy again at its first renewal in the new system, exactly as it would have done in the old one. Nothing in the migration should change what a customer pays, up or down, and if a system cannot hold the legacy premium we need to know why.

So the question for each group is not "which number is right?" but "why can Tessellate not hold the legacy number?".

Yusuf

-----Original Message-----
From: Ultan Brereton <ultan.brereton@kestrelmoor.example>
To: Yusuf Adeyemi <yusuf.adeyemi@kestrelmoor.example>
Cc: Saoirse Quigley <saoirse.quigley@kestrelmoor.example>
Date: Thu, 4 Dec 2025 17:47:02 +0000
Subject: Larch motor migration - premium differences after mock load 3

Yusuf,

The motor premium reconciliation for mock load 3 is done, and it needs Pricing before it goes further.

Of the 206,500 motor policies, 4,140 failed validation and did not load. Of the 202,360 that loaded, 3,870 (1.9%) carry a premium in Tessellate that differs from the legacy premium by more than the €1.00 tolerance. They fall into three groups:

| Cause | Policies | Direction |
|---|---|---|
| Mid-term adjustments: Tessellate recalculates the pro rata premium by a different day count | 2,140 | Either way, up to €9 |
| Protected no-claims discount loaded twice, as a cover and as a factor | 1,210 | Higher, €38 on average |
| Instalment charge loaded as premium | 520 | Higher |
| Total | 3,870 | |

None of these is a data quality problem in the legacy system; all three are about how Tessellate stores and calculates premium. Shane says that any fix that changes a customer's premium comes to you first, so here it is.

Ultan

Ultan Brereton
Data Migration Lead, Project Larch
