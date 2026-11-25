// Which on-page forms (not dialogs: those guard themselves through Dialog's
// `dirty`) are holding edits nobody has saved yet. TabbedPage asks before a
// tab switch unmounts one: Settings' Shop form used to vanish with whatever
// was typed into it.

const dirtyForms = new Set<string>()

/** Record whether the form `id` has unsaved edits. */
export function setUnsaved(id: string, dirty: boolean): void {
  if (dirty) dirtyForms.add(id)
  else dirtyForms.delete(id)
}

/** True while any registered form holds unsaved edits. */
export function hasUnsavedEdits(): boolean {
  return dirtyForms.size > 0
}
