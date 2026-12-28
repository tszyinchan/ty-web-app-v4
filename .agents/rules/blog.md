---
trigger: glob
description: Blog post writing style and editor format guidelines.
globs: "**/src/app/apps/jaxfr/features/blog/**"
---

# Blog Writing Style & Format

## Voice
Write like a real person venting or sharing a sharp story on their own blog, never like an AI tutorial or LinkedIn post.
- Open with a punchy hook and get to the conflict or twist in the first two short paragraphs.
- Keep it blunt, slightly self-deprecating, and concrete. Specific details (actual counts, commit streaks, absurd tradeoffs) beat abstract advice.
- Use short paragraphs with snappy rhythm. Aim tight and fast, roughly 250 to 400 words in English.
- Be honest about AI coding tools. Never pretend the user hand-wrote, audited, or counted code when an AI agent (Cursor, Antigravity, etc.) built, polished, or deleted it.
- Land on a real human feeling or takeaway in one or two lines, not a moral lecture.

## Avoid
- No summary tables, no numbered step-by-step blueprints, and no "What I learned" / "Key takeaways" wrap-up sections.
- No textbook or teaching tone, and no polite diplomatic hedging.
- No em dashes (`—`). Use commas, periods, colons, parentheses, or separate sentences.
- No bold-header bullets (`**Label:** explanation`).
- No filler transitions or polished corporate phrasing.

## Output Format for `/blog/new`
Provide copy-paste blocks matching the editor fields in `src/app/apps/jaxfr/features/blog/blog-edit.html`:
- Title (eye-catching, short, punchy)
- Slug (lowercase kebab-case matching `^[a-z0-9]+(?:-[a-z0-9]+)*$`)
- Summary (1 to 2 blunt sentences for list preview and SEO)
- Tags (comma-separated)
- Public Body (Markdown, GFM compatible)
- Private Notes (Jaxfr Only: commit hashes, file paths, internal DB notes)
