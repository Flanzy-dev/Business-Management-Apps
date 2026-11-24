import { create } from 'zustand'
import { persisted } from './persisted'

export type Language = 'en' | 'id'

interface LanguageStore {
  language: Language
  setLanguage: (language: Language) => void
}

export const useLanguageStore = create<LanguageStore>()(
  persisted(
    'language-store',
    (set) => ({
      language: 'en',
      setLanguage: (language) => set({ language }),
    })
  )
)
