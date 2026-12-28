export enum Tab {
  READING = 'reading',
  CHAT = 'chat',
  JOURNAL = 'journal',
  PROFILE = 'profile',
  MISSION_CONTROL = 'mission_control'
}

export interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
  isStreaming?: boolean;
  /** Why the reply is missing or incomplete; such messages are neither saved nor sent as context. */
  error?: string;
}

export interface JournalEntry {
  id: string;
  dateDay: string;
  dateMonth: string;
  title: string;
  preview: string;
  imageUrl?: string;
}
