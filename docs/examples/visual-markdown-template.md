# Visual Markdown Template

Use this pattern when a normal Markdown file needs to become presentation-ready.

## 1. What This Explains

Write the plain-English purpose first. Keep it short enough that someone can quote it in a meeting.

## 2. System Flow

```mermaid
flowchart LR
  A["Source document"] --> B["CAIT knowledge library"]
  B --> C["Search and filters"]
  C --> D["Reader preview"]
  D --> E["Copy-ready citation"]
```

## 3. Decision Path

```mermaid
flowchart TD
  A["Does the audience need proof?"] -->|"Yes"| B["Show source and citation"]
  A -->|"No"| C["Show summary"]
  B --> D["Open original file"]
  C --> E["Keep narrative moving"]
```

## 4. Data Model

```mermaid
erDiagram
  DOCUMENT ||--o{ TAG : "has"
  DOCUMENT ||--|| SOURCE : "opens"
  FOLDER ||--o{ DOCUMENT : "contains"
```

## 5. Source Notes

- Original path:
- Owner:
- Updated:
- Audience:
