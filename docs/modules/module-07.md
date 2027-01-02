# Module 07 — Story Bible

**Status:** Complete and merged — feature PR [#42](https://github.com/shaikirfan129/StoryForge/pull/42), audit fix [#43](https://github.com/shaikirfan129/StoryForge/pull/43); latest follow-up merge `ef4702c2ca489b4bdafe69d184e26aad756d68c1`  
**Owner:** Book-scoped canon, story-universe reference and relationship records  
**Depends on:** Module 02 — Storage and Data Management; Module 03 — Library Management  
**Route:** \`story-bible\`  
**Storage:** Existing Module 02 \`storyBible\` repository

## Purpose

Module 07 provides one organised, searchable source of truth for the facts, people, places, systems and narrative information belonging to a book. The Story Bible is shared by every edition of a book. It must not duplicate edition-specific manuscript content or create a second persistence layer.

## The 12-section foundation

Every entry belongs to one of these sections:

1. **Characters** — character identities, profiles, histories and traits.
2. **Locations & Geography** — places, settlements, regions, maps and physical geography.
3. **Organisations & Factions** — groups, institutions, alliances and hierarchies.
4. **Worldbuilding & Cultures** — societies, customs, traditions, histories and everyday life.
5. **Rules, Powers & Systems** — magic, technology, abilities, laws, constraints and operating rules.
6. **Timeline & History** — eras, dates, historical events and chronology.
7. **Relationships** — relationship-specific canon entries, supported alongside links between any two Story Bible entries.
8. **Objects & Items** — artifacts, equipment, heirlooms and important possessions.
9. **Story Events & Plot** — incidents, reveals, turning points and established plot facts.
10. **Terminology & Naming** — names, languages, titles, phrases and naming conventions.
11. **Themes & Narrative** — themes, motifs, narrative principles and story intent.
12. **Additional Canon & References** — canon information that does not fit another section and reference material.

An additional **All sections** view aggregates every section; it does not introduce a thirteenth content category.

## Entry contract

A new entry is stored in the existing \`storyBible\` object store and has this shape:

\`\`\`js
{
  id: "stable-string-id",
  bookId: "owning-book-id",
  section: "characters",
  title: "Mira Khan",
  description: "A cartographer from Aster City.",
  structuredFields: {
    Age: "24",
    Role: "Cartographer"
  },
  tags: ["protagonist", "mapmaker"],
  canonStatus: "canon",
  relationships: [
    { targetId: "another-story-bible-entry-id", type: "lives in" }
  ],
  references: [
    { label: "Character notebook", locator: "Page 4", note: "Original author reference" }
  ],
  evidence: [
    { claim: "Mira is a cartographer", evidence: "Confirmed in Chapter 3." }
  ],
  createdAt: "ISO-8601",
  updatedAt: "ISO-8601"
}
\`\`\`

- \`section\` must be one of the 12 section IDs.
- \`title\` is required; \`description\` is optional.
- \`structuredFields\` is a key/value object; the editor accepts one \`Name: value\` pair per line.
- \`tags\` are de-duplicated strings.
- \`canonStatus\` is one of \`canon\`, \`provisional\`, \`disputed\`, \`alternate\`, \`non-canon\` or \`deprecated\`. New records default to provisional.
- \`relationships\` are directed typed links to other entries in the same book. Self-links, duplicate targets, missing targets and cross-book targets are rejected.
- \`references\` contain a human-readable label, optional URL or free-form source locator, and optional note.
- \`evidence\` records a claim alongside its supporting text or rationale.
- \`createdAt\` is preserved on edit; \`updatedAt\` changes on every successful save.

The shared Module 02 validator continues to enforce the generic \`id\` and \`bookId\` record requirements. Module 07 validates its domain-specific fields before repository writes.

## Workflows and search

- Open Story Bible from the current Book Overview. If no book is selected, choose a book through the existing Library flow.
- Switch among All sections and the 12 section filters.
- Create and edit entries; delete an entry with confirmation.
- Deleting an entry removes incoming links from the other entries in the same book.
- Search titles, descriptions, structured fields, tags, canon status, references, evidence and linked-entry titles.
- Review canon status, tags, structured facts, relationships, references and evidence on each entry.
- Show entry totals, canon totals and provisional totals at workspace level.

Search and category filters are in-memory over the selected book's records. Persistence is immediate on successful save; reloads and book switches read from the existing repository.

## Ownership and compatibility

- Module 02 remains the only persistence boundary. There is no new database, object store or schema version.
- Module 03 owns the selected book. Module 07 filters every read and relationship by that book ID.
- Module 05 editions do not scope Story Bible records. The same canon applies to all editions of a book.
- Module 04 already reads Story Bible records for its summary and recent activity; the summary now recognises the new per-entry \`section\` field while retaining counts for older grouped \`sections\` records.
- Older aggregate records with \`sections\`, \`entries\` or \`data\` fields are retained and displayed under Additional Canon & References as legacy imported data. They are not destructively rewritten.
- Story Bible records are already part of Module 02 JSON backups. Backup import now remaps Story Bible-to-Story Bible relationship IDs along with duplicate entry IDs and rejects missing, self or cross-book relationship targets before the atomic write transaction.

## Acceptance criteria

- [x] All 12 named sections are available and filterable.
- [x] Entries can be created, edited, deleted and reloaded without losing data.
- [x] Every entry supports title, description, structured fields, tags, canon status, relationships, references, evidence and timestamps.
- [x] Search finds matches in titles, descriptions, fields, tags, references, evidence and relationship targets.
- [x] Relationships are restricted to the active book and remain intact after backup restore with duplicate-ID remapping.
- [x] Records from one book never appear in another book's Story Bible.
- [x] Story Bible remains shared when editions change.
- [x] Existing Book Overview behaviour, legacy Story Bible records and all earlier module acceptance tests remain green.
- [x] Raw-static hosting loads the module with the current shared release cache key.
- [x] Latest-head unit, mobile browser, raw-static browser, syntax and production-build checks pass before merge.

## Boundaries

AI-assisted manuscript extraction, proposal review and canon revision history are owned by Module 09. Module 07 remains the owner of the Story Bible entry editor and validates every applied entry. It does not accept direct AI writes. Collaborative editing, cloud sync, a visual map editor and typed foreign-key links directly into chapter paragraphs remain outside this module. References can record URLs and human-readable source locations; a future research module may add richer source objects.
