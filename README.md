# Skunkworks Academy Beginner IT Collection

**Public Docusaurus website:** https://skunkworks-academy.github.io/digital-platform-courses/

## Five beginner courses

| Code | Course | Duration | Public route |
|---|---|---|---|
| SKW-BEG-AI-101 | Generative AI & ChatGPT for Beginners | 6–8 hours | /beginner/ai/ |
| SKW-BEG-SEC-101 | Cybersecurity Essentials & Online Safety | 6–8 hours | /beginner/cybersecurity/ |
| SKW-BEG-IT-101 | IT Support & Computer Troubleshooting | 8–10 hours | /beginner/it-support/ |
| SKW-BEG-M365-101 | Microsoft 365 & Excel Productivity Essentials | 8–10 hours | /beginner/microsoft-productivity/ |
| SKW-BEG-CLD-101 | Cloud Computing Fundamentals | 6–8 hours | /beginner/cloud/ |

Every course has **six lessons**, **three practical labs**, a twelve-question knowledge check with feedback, **five independent practical assessments**, a course guide, references and interactive five-item before/after learning diagnostics. Each assessment supplies its own fictional inputs and is submitted, marked and retried separately. A local browser checklist allows students to mark module, lab and individual assessment preparation.

The five activities offer 15, 25, 25, 20 and 15 marks. Each requires at least 70% using whole marks (11, 18, 18, 14 and 11 respectively), plus every applicable critical safety check. Scores are not pooled to compensate for an unsuccessful activity. The knowledge threshold remains 10/12. Browser progress is formative and cannot issue a verified award.

## Course operations

This edition publishes full course lessons publicly for learning. Price of USD 50 per course is a **proposed commercial model**, not an active checkout or paid entitlement. No PayPal credentials or private learner records are present in the static site. The Academy Portal payment issue remains open until a backend can verify one-time purchases, bind per-course enrolments, send welcome emails and issue verified achievements.

## Build and QA

```sh
npm ci
npm run validate:pilot
npm run validate:beginner
npm run test:assessment-progress
npm run typecheck
npm run build
```

GitHub Actions validates PRs before merger, then deploys the `build` directory to Pages on `main`. Do not call the collection live until the Pages deployment is successful and the public URLs have been verified.

CI also serves the actual static build and checks desktop/mobile progress migration, course-specific workbook retention, individual assessment and knowledge-score readiness, legacy links, blocked storage and the authorised award boundary. It runs the existing static/hydrated learning-studio keyboard acceptance on the same build.

## Compatibility and assessment maintenance

The existing `assessment/capstone.mdx` document IDs, public routes and historical heading anchors remain supported for bookmarks and locally saved workbook notes. Their learner-facing content now presents independent activities. Existing module, lab and knowledge-check progress remains available. A historical `Capstone evidence` marker is retained in stored data but never completes the five new assessment checkpoints. The previous `/beginner/productivity/` assessment pages direct learners to the canonical Microsoft productivity pack.
