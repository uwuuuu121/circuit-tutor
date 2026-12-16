# Circuit Tutor

**Learn circuit analysis, one equation at a time — directly inside Atlassian Confluence.**

Built with React and Atlassian Forge · V4.8 · linyoyo Labs

## Overview

Circuit Tutor is an interactive learning app for students, self-taught learners, and engineering teams learning the fundamentals of DC circuit analysis. It turns static circuit diagrams and equations into guided lessons, randomized exercises, and measurable learning progress.

Rather than simply displaying the answer, Circuit Tutor helps learners identify the appropriate circuit law, construct an equation, and work toward a numerical solution. It brings this workflow into Confluence, where teams can already organize technical documentation and onboarding materials.

## Motivation

Circuit Tutor grew out of my own experience learning circuit analysis independently. Understanding how to choose a reference node, establish a current direction, or translate a circuit into equations was often more challenging than the arithmetic itself.

I wanted to build the learning tool I wished I had: one that explains the reasoning behind each step, lets me experiment with different circuit values, and gives me a way to practice independently without losing track of my progress.

## Features

| Feature | What it does |
| --- | --- |
| Learning Mode | Interactive circuit diagrams, editable parameters, and four-step guided solutions. |
| Practice Mode | Three stages per exercise: a multiple-choice concept question followed by two numerical question stages. |
| Randomized circuits | Generates classroom-friendly source and resistance values for repeated practice. |
| Shuffled answer choices | Randomizes the four multiple-choice options and avoids repeating the correct option position when starting another problem in the same practice session. |
| Hints and explanations | Provides guidance, answer checking, worked solutions, and readable stacked fractions. |
| Practice results | Shows a circular percentage score and tracks independent solutions and first-attempt accuracy. |
| Learning Dashboard | Retrieves saved practice summaries so learners can review their progress across chapters and sessions. |
| Privacy controls | Allows authenticated users to delete their own saved learning data. |

## Supported circuit analysis methods

| Chapter | Learning objective |
| --- | --- |
| Nodal Analysis | Determine node voltages using Kirchhoff's Current Law (KCL). |
| Mesh Analysis | Determine loop currents using Kirchhoff's Voltage Law (KVL). |
| Supernode | Analyze nodes connected by a floating ideal voltage source. |
| Supermesh | Analyze adjacent meshes that share an ideal current source. |
| Thevenin's Theorem | Reduce a circuit to an equivalent voltage source and series resistance. |
| Norton's Theorem | Reduce a circuit to an equivalent current source and parallel resistance. |

## How to use

1. Install Circuit Tutor on a Confluence Cloud site using the app's shared installation link. Installation requires the appropriate site permissions. The distribution link is provided separately for evaluation.
2. Open **Apps → Circuit Tutor** in Confluence. The exact navigation labels may vary by site language or interface.
3. Choose one of the six chapters.
4. In **Learning Mode**, change circuit parameters or select **Randomize values** and follow the guided solution.
5. In **Practice Mode**, answer the three question stages. Round numerical answers to three decimal places as instructed.
6. Review your practice score and open the **Learning Dashboard** to see saved results.
7. Select **New problem** to practice with a new circuit and a different answer order.

## Why Confluence?

Engineering knowledge is often stored in documentation, but reading documentation alone is not always enough to develop problem-solving skills. Circuit Tutor brings active practice into the same workspace.

Potential use cases include electrical engineering education, technical onboarding, hardware team knowledge sharing, and independent study. Learners can revisit circuit fundamentals without leaving their Confluence environment.

## Technical architecture

```mermaid
flowchart TD
    A[Confluence Cloud] --> B[Forge Custom UI - React]
    B --> C[SVG circuit diagrams and local DC calculations]
    B --> D[Learning and practice workflows]
    B -->|Forge Bridge| E[Forge Resolver]
    E --> F[Forge KVS - learning records]
    G[Scheduled privacy handler] --> F
    G --> H[Atlassian personal data reporting]
```

- **Frontend:** React, JavaScript, and SVG circuit diagrams.
- **Platform:** Atlassian Forge Custom UI for Confluence, with a global page and macro integration.
- **Backend:** Forge Resolver and Forge Bridge for authenticated operations.
- **Storage:** Forge Key-Value Store (KVS) for completed practice summaries.
- **Circuit calculations:** Lesson-specific DC circuit equations evaluated locally in the frontend.
- **Privacy:** User-scoped record access, a learning-data deletion control, and a scheduled personal-data reporting handler.

Circuit Tutor does not require an external circuit-solving service or an external AI API to calculate its answers.

## Project structure

```text
circuit-tutor/
├── manifest.yml                    # Forge modules and permissions
├── package.json                     # Backend dependencies
├── src/
│   └── index.js                     # Backend resolvers and privacy handler
└── static/
    └── hello-world/
        ├── package.json             # Frontend dependencies
        └── src/
            ├── App.js               # Lessons, circuit calculations, practice and dashboard
            └── index.js             # React entry point
```

Key files only; generated build output and dependency directories are omitted.

## Development setup

Prerequisites: a compatible Node.js environment, npm, an authenticated Atlassian Forge CLI, and a Confluence Cloud development site. Deployment of this registered Forge app requires authorized developer access.

From the project root (the `html` branch):

```bash
npm install
cd static/hello-world
npm install
npm run build
cd ../..
forge lint
forge deploy -e development
forge install -e development
```

For an existing development installation, use `forge install --upgrade -e development` when a deployment requires an installation upgrade. Review any requested permission changes before approval.

## Data and privacy

Circuit calculations are performed locally. Completed practice summaries are stored in Forge KVS and associated with the authenticated user within the app installation. The learning dashboard provides a self-service option to delete saved learning data.

See the [Circuit Tutor Privacy Policy](https://gist.github.com/uwuuuu121/bd13afde120739c54d34b20647457a09) for details.

## Current release and scope

**V4.8** focuses on improved exercise variety: manageable randomized circuit parameters and shuffled multiple-choice answers, while retaining the existing lessons, learning records, and privacy controls.

Circuit Tutor currently covers six predefined, idealized DC circuit configurations. It is an educational tool, not a general-purpose circuit simulator, PCB design tool, or substitute for engineering verification. AC analysis, transient simulation, and arbitrary circuit editing are outside the current scope.

## Author

**linyoyo Labs** · [GitHub](https://github.com/uwuuuu121)

Created as an independent educational software project for Atlassian Codegeist 2026.

*From learning circuit analysis to building a tool that helps others learn it.*
