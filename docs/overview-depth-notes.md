# Overview depth: what changed and why

Problem: the Overview showed a few numbers and tables, so it felt short and gave no sense of how work moves through the business.

Change: four sections below the existing tables, all read from records the database already keeps.
- Pipeline by stage, from the revenue summary.
- Scheduled follow-ups, with overdue ones marked.
- Recent workflow runs, with any error shown.
- The workspace record trail, from the audit log.

How we'll know it works: an owner signs in, scrolls past the tables, and sees the four sections populated from their own records, or a clear empty message when there is no data.

Not included: automatic summaries, AI answers, and any metric that isn't calculated from stored records.
