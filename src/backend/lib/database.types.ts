/**
 * Database types for the PT Clinical Hub.
 *
 * Hand-written to mirror `supabase/schema.sql` exactly. Once the Supabase
 * project exists you can regenerate this file instead of maintaining it:
 *
 *   npx supabase gen types typescript --project-id <project-ref> \
 *     --schema public > src/lib/database.types.ts
 *
 * Regenerating is safe: the shapes are identical, and generated types also
 * include the auth.users relationships.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Locale = 'en' | 'ar';
export type SummaryMode = 'quick' | 'pico' | 'critical' | 'detailed';
export type ExplanationLevel = 'simple' | 'academic' | 'clinical';
export type BodySystem = 'msk' | 'neuro' | 'cardiopulm' | 'other';
export type ItemSource =
  | 'pubmed'
  | 'europepmc'
  | 'pedro'
  | 'scholar'
  | 'openlibrary'
  | 'upload'
  | 'web'
  | 'manual';
export type ItemType =
  | 'research'
  | 'review'
  | 'guideline'
  | 'book'
  | 'lecture'
  | 'pdf'
  | 'video'
  | 'web'
  | 'anatomy3d'
  | 'case'
  | 'other';
export type CaseDifficulty = 'beginner' | 'intermediate' | 'advanced';
export type CaseSource = 'manual' | 'generated' | 'lecture' | 'paper';
export type SummaryLanguage = 'en' | 'ar' | 'mixed';

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          locale: Locale;
          summary_mode: SummaryMode;
          explanation_level: ExplanationLevel;
          terms_locked: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name?: string | null;
          locale?: Locale;
          summary_mode?: SummaryMode;
          explanation_level?: ExplanationLevel;
          terms_locked?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          display_name?: string | null;
          locale?: Locale;
          summary_mode?: SummaryMode;
          explanation_level?: ExplanationLevel;
          terms_locked?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      regions: {
        Row: {
          id: string;
          owner_id: string;
          slug: string;
          name_en: string;
          name_ar: string;
          body_system: BodySystem;
          sort_order: number;
          is_archived: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id?: string;
          slug: string;
          name_en: string;
          name_ar: string;
          body_system?: BodySystem;
          sort_order?: number;
          is_archived?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          slug?: string;
          name_en?: string;
          name_ar?: string;
          body_system?: BodySystem;
          sort_order?: number;
          is_archived?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      library_items: {
        Row: {
          id: string;
          owner_id: string;
          region_id: string | null;
          folder: string;
          title: string;
          source: ItemSource;
          url: string | null;
          type: ItemType;
          tags: string[];
          authors: string[];
          year: number | null;
          external_id: string | null;
          citation: string | null;
          blurb: string | null;
          metadata: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id?: string;
          region_id?: string | null;
          folder?: string;
          title: string;
          source?: ItemSource;
          url?: string | null;
          type?: ItemType;
          tags?: string[];
          authors?: string[];
          year?: number | null;
          external_id?: string | null;
          citation?: string | null;
          blurb?: string | null;
          metadata?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          region_id?: string | null;
          folder?: string;
          title?: string;
          source?: ItemSource;
          url?: string | null;
          type?: ItemType;
          tags?: string[];
          authors?: string[];
          year?: number | null;
          external_id?: string | null;
          citation?: string | null;
          blurb?: string | null;
          metadata?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'library_items_region_id_fkey';
            columns: ['region_id'];
            isOneToOne: false;
            referencedRelation: 'regions';
            referencedColumns: ['id'];
          },
        ];
      };
      notes: {
        Row: {
          id: string;
          owner_id: string;
          item_id: string | null;
          title: string;
          content_md: string;
          content_json: Json | null;
          tags: string[];
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id?: string;
          item_id?: string | null;
          title?: string;
          content_md?: string;
          content_json?: Json | null;
          tags?: string[];
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          item_id?: string | null;
          title?: string;
          content_md?: string;
          content_json?: Json | null;
          tags?: string[];
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notes_item_id_fkey';
            columns: ['item_id'];
            isOneToOne: false;
            referencedRelation: 'library_items';
            referencedColumns: ['id'];
          },
        ];
      };
      summaries: {
        Row: {
          id: string;
          owner_id: string;
          item_id: string;
          mode: SummaryMode;
          language: SummaryLanguage;
          body: string;
          citations: Json;
          model: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id?: string;
          item_id: string;
          mode: SummaryMode;
          language?: SummaryLanguage;
          body: string;
          citations?: Json;
          model?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          item_id?: string;
          mode?: SummaryMode;
          language?: SummaryLanguage;
          body?: string;
          citations?: Json;
          model?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'summaries_item_id_fkey';
            columns: ['item_id'];
            isOneToOne: false;
            referencedRelation: 'library_items';
            referencedColumns: ['id'];
          },
        ];
      };
      flashcards: {
        Row: {
          id: string;
          owner_id: string;
          item_id: string | null;
          note_id: string | null;
          front: string;
          back: string;
          hint: string | null;
          tags: string[];
          box: number;
          ease: number;
          interval_days: number;
          review_count: number;
          lapses: number;
          due_at: string;
          last_reviewed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id?: string;
          item_id?: string | null;
          note_id?: string | null;
          front: string;
          back: string;
          hint?: string | null;
          tags?: string[];
          box?: number;
          ease?: number;
          interval_days?: number;
          review_count?: number;
          lapses?: number;
          due_at?: string;
          last_reviewed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          item_id?: string | null;
          note_id?: string | null;
          front?: string;
          back?: string;
          hint?: string | null;
          tags?: string[];
          box?: number;
          ease?: number;
          interval_days?: number;
          review_count?: number;
          lapses?: number;
          due_at?: string;
          last_reviewed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'flashcards_item_id_fkey';
            columns: ['item_id'];
            isOneToOne: false;
            referencedRelation: 'library_items';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'flashcards_note_id_fkey';
            columns: ['note_id'];
            isOneToOne: false;
            referencedRelation: 'notes';
            referencedColumns: ['id'];
          },
        ];
      };
      quiz_attempts: {
        Row: {
          id: string;
          owner_id: string;
          item_id: string | null;
          region_id: string | null;
          quiz_title: string | null;
          score: number;
          max_score: number;
          weak_topics: string[];
          answers: Json;
          duration_seconds: number | null;
          taken_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          owner_id?: string;
          item_id?: string | null;
          region_id?: string | null;
          quiz_title?: string | null;
          score?: number;
          max_score?: number;
          weak_topics?: string[];
          answers?: Json;
          duration_seconds?: number | null;
          taken_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          item_id?: string | null;
          region_id?: string | null;
          quiz_title?: string | null;
          score?: number;
          max_score?: number;
          weak_topics?: string[];
          answers?: Json;
          duration_seconds?: number | null;
          taken_at?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'quiz_attempts_item_id_fkey';
            columns: ['item_id'];
            isOneToOne: false;
            referencedRelation: 'library_items';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'quiz_attempts_region_id_fkey';
            columns: ['region_id'];
            isOneToOne: false;
            referencedRelation: 'regions';
            referencedColumns: ['id'];
          },
        ];
      };
      cases: {
        Row: {
          id: string;
          owner_id: string;
          region_id: string | null;
          item_id: string | null;
          title: string;
          difficulty: CaseDifficulty;
          scenario: string;
          steps: Json;
          tags: string[];
          source: CaseSource;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id?: string;
          region_id?: string | null;
          item_id?: string | null;
          title: string;
          difficulty?: CaseDifficulty;
          scenario?: string;
          steps?: Json;
          tags?: string[];
          source?: CaseSource;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          region_id?: string | null;
          item_id?: string | null;
          title?: string;
          difficulty?: CaseDifficulty;
          scenario?: string;
          steps?: Json;
          tags?: string[];
          source?: CaseSource;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'cases_region_id_fkey';
            columns: ['region_id'];
            isOneToOne: false;
            referencedRelation: 'regions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'cases_item_id_fkey';
            columns: ['item_id'];
            isOneToOne: false;
            referencedRelation: 'library_items';
            referencedColumns: ['id'];
          },
        ];
      };
      case_attempts: {
        Row: {
          id: string;
          owner_id: string;
          case_id: string;
          score: number;
          max_score: number;
          completed: boolean;
          step_results: Json;
          duration_seconds: number | null;
          started_at: string;
          completed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          owner_id?: string;
          case_id: string;
          score?: number;
          max_score?: number;
          completed?: boolean;
          step_results?: Json;
          duration_seconds?: number | null;
          started_at?: string;
          completed_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          case_id?: string;
          score?: number;
          max_score?: number;
          completed?: boolean;
          step_results?: Json;
          duration_seconds?: number | null;
          started_at?: string;
          completed_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'case_attempts_case_id_fkey';
            columns: ['case_id'];
            isOneToOne: false;
            referencedRelation: 'cases';
            referencedColumns: ['id'];
          },
        ];
      };
      search_history: {
        Row: {
          id: string;
          owner_id: string;
          query: string;
          sources: string[];
          filters: Json;
          result_count: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          owner_id?: string;
          query: string;
          sources?: string[];
          filters?: Json;
          result_count?: number | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          query?: string;
          sources?: string[];
          filters?: Json;
          result_count?: number | null;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      prune_search_history: {
        Args: { p_owner: string; p_keep?: number };
        Returns: number;
      };
      seed_default_regions: {
        Args: { p_owner: string };
        Returns: undefined;
      };
      export_my_data: {
        Args: Record<string, never>;
        Returns: Json;
      };
      delete_my_account: {
        Args: Record<string, never>;
        Returns: undefined;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}

/** Row type for any public table. */
export type TableName = keyof Database['public']['Tables'];
export type RowOf<T extends TableName> = Database['public']['Tables'][T]['Row'];
export type InsertOf<T extends TableName> = Database['public']['Tables'][T]['Insert'];
export type UpdateOf<T extends TableName> = Database['public']['Tables'][T]['Update'];
