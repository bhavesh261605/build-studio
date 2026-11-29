export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          actor_role: string
          created_at: string
          id: string
          metadata: Json
          resource_id: string | null
          resource_type: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          actor_role?: string
          created_at?: string
          id?: string
          metadata?: Json
          resource_id?: string | null
          resource_type: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_role?: string
          created_at?: string
          id?: string
          metadata?: Json
          resource_id?: string | null
          resource_type?: string
        }
        Relationships: []
      }
      companies: {
        Row: {
          created_at: string
          created_by: string | null
          domain: string
          id: string
          is_demo: boolean
          name: string
          registration_number: string
          status: Database["public"]["Enums"]["company_status"]
          updated_at: string
          verified_at: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          domain: string
          id?: string
          is_demo?: boolean
          name: string
          registration_number?: string
          status?: Database["public"]["Enums"]["company_status"]
          updated_at?: string
          verified_at?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          domain?: string
          id?: string
          is_demo?: boolean
          name?: string
          registration_number?: string
          status?: Database["public"]["Enums"]["company_status"]
          updated_at?: string
          verified_at?: string | null
        }
        Relationships: []
      }
      company_members: {
        Row: {
          company_id: string
          created_at: string
          id: string
          member_role: string
          user_id: string
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          member_role: string
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          member_role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_members_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_offer_records: {
        Row: {
          annual_ctc: number
          candidate_name: string
          company_id: string
          created_at: string
          created_by: string | null
          designation: string
          id: string
          issue_date: string | null
          offer_reference: string
          verification_code: string
        }
        Insert: {
          annual_ctc: number
          candidate_name: string
          company_id: string
          created_at?: string
          created_by?: string | null
          designation: string
          id?: string
          issue_date?: string | null
          offer_reference: string
          verification_code?: string
        }
        Update: {
          annual_ctc?: number
          candidate_name?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          designation?: string
          id?: string
          issue_date?: string | null
          offer_reference?: string
          verification_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_offer_records_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_verification_requests: {
        Row: {
          company_id: string
          created_at: string
          decided_at: string | null
          decision_note: string | null
          evidence_note: string
          id: string
          reviewer_id: string | null
          status: string
          submitted_by: string
        }
        Insert: {
          company_id: string
          created_at?: string
          decided_at?: string | null
          decision_note?: string | null
          evidence_note: string
          id?: string
          reviewer_id?: string | null
          status?: string
          submitted_by: string
        }
        Update: {
          company_id?: string
          created_at?: string
          decided_at?: string | null
          decision_note?: string | null
          evidence_note?: string
          id?: string
          reviewer_id?: string | null
          status?: string
          submitted_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_verification_requests_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      compensation_access_logs: {
        Row: {
          accessed_at: string
          candidate_id: string
          consent_request_id: string
          fields: string[]
          hr_user_id: string
          id: string
        }
        Insert: {
          accessed_at?: string
          candidate_id: string
          consent_request_id: string
          fields: string[]
          hr_user_id: string
          id?: string
        }
        Update: {
          accessed_at?: string
          candidate_id?: string
          consent_request_id?: string
          fields?: string[]
          hr_user_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "compensation_access_logs_consent_request_id_fkey"
            columns: ["consent_request_id"]
            isOneToOne: false
            referencedRelation: "consent_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      consent_permissions: {
        Row: {
          consent_request_id: string
          created_at: string
          expires_at: string
          granted_fields: string[]
          id: string
          revoked_at: string | null
        }
        Insert: {
          consent_request_id: string
          created_at?: string
          expires_at: string
          granted_fields: string[]
          id?: string
          revoked_at?: string | null
        }
        Update: {
          consent_request_id?: string
          created_at?: string
          expires_at?: string
          granted_fields?: string[]
          id?: string
          revoked_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "consent_permissions_consent_request_id_fkey"
            columns: ["consent_request_id"]
            isOneToOne: true
            referencedRelation: "consent_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      consent_requests: {
        Row: {
          candidate_id: string
          company_id: string
          created_at: string
          decided_at: string | null
          document_id: string | null
          hr_user_id: string
          id: string
          purpose: string
          requested_fields: string[]
          status: Database["public"]["Enums"]["consent_status"]
        }
        Insert: {
          candidate_id: string
          company_id: string
          created_at?: string
          decided_at?: string | null
          document_id?: string | null
          hr_user_id: string
          id?: string
          purpose: string
          requested_fields: string[]
          status?: Database["public"]["Enums"]["consent_status"]
        }
        Update: {
          candidate_id?: string
          company_id?: string
          created_at?: string
          decided_at?: string | null
          document_id?: string | null
          hr_user_id?: string
          id?: string
          purpose?: string
          requested_fields?: string[]
          status?: Database["public"]["Enums"]["consent_status"]
        }
        Relationships: [
          {
            foreignKeyName: "consent_requests_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consent_requests_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "offer_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      document_fingerprints: {
        Row: {
          created_at: string
          document_id: string
          id: string
          sha256: string
          text_shingles: string[]
        }
        Insert: {
          created_at?: string
          document_id: string
          id?: string
          sha256: string
          text_shingles?: string[]
        }
        Update: {
          created_at?: string
          document_id?: string
          id?: string
          sha256?: string
          text_shingles?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "document_fingerprints_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: true
            referencedRelation: "offer_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      extracted_offer_details: {
        Row: {
          annual_bonus: number | null
          annual_ctc: number | null
          authorized_signatory: string | null
          candidate_name: string | null
          company_name: string | null
          department: string | null
          designation: string | null
          document_id: string
          fixed_compensation: number | null
          issue_date: string | null
          issuer_email: string | null
          joining_bonus: number | null
          joining_date: string | null
          location: string | null
          offer_reference: string | null
          raw_text: string | null
          source: string
          updated_at: string
          variable_compensation: number | null
        }
        Insert: {
          annual_bonus?: number | null
          annual_ctc?: number | null
          authorized_signatory?: string | null
          candidate_name?: string | null
          company_name?: string | null
          department?: string | null
          designation?: string | null
          document_id: string
          fixed_compensation?: number | null
          issue_date?: string | null
          issuer_email?: string | null
          joining_bonus?: number | null
          joining_date?: string | null
          location?: string | null
          offer_reference?: string | null
          raw_text?: string | null
          source?: string
          updated_at?: string
          variable_compensation?: number | null
        }
        Update: {
          annual_bonus?: number | null
          annual_ctc?: number | null
          authorized_signatory?: string | null
          candidate_name?: string | null
          company_name?: string | null
          department?: string | null
          designation?: string | null
          document_id?: string
          fixed_compensation?: number | null
          issue_date?: string | null
          issuer_email?: string | null
          joining_bonus?: number | null
          joining_date?: string | null
          location?: string | null
          offer_reference?: string | null
          raw_text?: string | null
          source?: string
          updated_at?: string
          variable_compensation?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "extracted_offer_details_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: true
            referencedRelation: "offer_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      fraud_ai_reviews: {
        Row: {
          created_at: string
          evidence_snapshot: Json
          id: string
          model: string
          moderator_id: string
          report_id: string
          result: Json
        }
        Insert: {
          created_at?: string
          evidence_snapshot: Json
          id?: string
          model: string
          moderator_id: string
          report_id: string
          result: Json
        }
        Update: {
          created_at?: string
          evidence_snapshot?: Json
          id?: string
          model?: string
          moderator_id?: string
          report_id?: string
          result?: Json
        }
        Relationships: [
          {
            foreignKeyName: "fraud_ai_reviews_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "fraud_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      fraud_appeals: {
        Row: {
          appellant_id: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          id: string
          reason: string
          registry_id: string
          status: string
        }
        Insert: {
          appellant_id: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          id?: string
          reason: string
          registry_id: string
          status?: string
        }
        Update: {
          appellant_id?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          id?: string
          reason?: string
          registry_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "fraud_appeals_registry_id_fkey"
            columns: ["registry_id"]
            isOneToOne: false
            referencedRelation: "fraud_registry"
            referencedColumns: ["id"]
          },
        ]
      }
      fraud_evidence: {
        Row: {
          created_at: string
          file_name: string
          id: string
          note: string
          report_id: string
          storage_path: string
          uploaded_by: string
        }
        Insert: {
          created_at?: string
          file_name: string
          id?: string
          note?: string
          report_id: string
          storage_path: string
          uploaded_by: string
        }
        Update: {
          created_at?: string
          file_name?: string
          id?: string
          note?: string
          report_id?: string
          storage_path?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "fraud_evidence_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "fraud_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      fraud_investigations: {
        Row: {
          actor_id: string
          created_at: string
          from_status: Database["public"]["Enums"]["case_status"]
          id: string
          note: string
          report_id: string
          to_status: Database["public"]["Enums"]["case_status"]
        }
        Insert: {
          actor_id: string
          created_at?: string
          from_status: Database["public"]["Enums"]["case_status"]
          id?: string
          note: string
          report_id: string
          to_status: Database["public"]["Enums"]["case_status"]
        }
        Update: {
          actor_id?: string
          created_at?: string
          from_status?: Database["public"]["Enums"]["case_status"]
          id?: string
          note?: string
          report_id?: string
          to_status?: Database["public"]["Enums"]["case_status"]
        }
        Relationships: [
          {
            foreignKeyName: "fraud_investigations_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "fraud_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      fraud_registry: {
        Row: {
          appeal_status: string
          case_id: string
          created_at: string
          decision_status: string
          entity_identifier: string
          entity_type: string
          evidence_refs: string[]
          finding_summary: string
          id: string
          investigation_date: string
          report_id: string
          reviewer_id: string
          updated_at: string
        }
        Insert: {
          appeal_status?: string
          case_id: string
          created_at?: string
          decision_status?: string
          entity_identifier: string
          entity_type: string
          evidence_refs?: string[]
          finding_summary: string
          id?: string
          investigation_date?: string
          report_id: string
          reviewer_id: string
          updated_at?: string
        }
        Update: {
          appeal_status?: string
          case_id?: string
          created_at?: string
          decision_status?: string
          entity_identifier?: string
          entity_type?: string
          evidence_refs?: string[]
          finding_summary?: string
          id?: string
          investigation_date?: string
          report_id?: string
          reviewer_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fraud_registry_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: true
            referencedRelation: "fraud_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      fraud_reports: {
        Row: {
          case_id: string
          category: Database["public"]["Enums"]["fraud_category"]
          created_at: string
          description: string
          entity_identifier: string
          entity_type: string
          id: string
          related_company_id: string | null
          related_document_id: string | null
          reporter_id: string
          status: Database["public"]["Enums"]["case_status"]
          updated_at: string
        }
        Insert: {
          case_id?: string
          category: Database["public"]["Enums"]["fraud_category"]
          created_at?: string
          description: string
          entity_identifier: string
          entity_type: string
          id?: string
          related_company_id?: string | null
          related_document_id?: string | null
          reporter_id: string
          status?: Database["public"]["Enums"]["case_status"]
          updated_at?: string
        }
        Update: {
          case_id?: string
          category?: Database["public"]["Enums"]["fraud_category"]
          created_at?: string
          description?: string
          entity_identifier?: string
          entity_type?: string
          id?: string
          related_company_id?: string | null
          related_document_id?: string | null
          reporter_id?: string
          status?: Database["public"]["Enums"]["case_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fraud_reports_related_company_id_fkey"
            columns: ["related_company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fraud_reports_related_document_id_fkey"
            columns: ["related_document_id"]
            isOneToOne: false
            referencedRelation: "offer_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          id: string
          link: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        Insert: {
          body?: string
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      offer_documents: {
        Row: {
          candidate_id: string
          company_id: string | null
          created_at: string
          extraction_status: string
          file_name: string
          id: string
          last_evaluated_at: string | null
          mime_type: string
          sha256: string
          size_bytes: number
          status: Database["public"]["Enums"]["offer_status"]
          storage_path: string
          updated_at: string
        }
        Insert: {
          candidate_id: string
          company_id?: string | null
          created_at?: string
          extraction_status?: string
          file_name: string
          id?: string
          last_evaluated_at?: string | null
          mime_type: string
          sha256: string
          size_bytes: number
          status?: Database["public"]["Enums"]["offer_status"]
          storage_path: string
          updated_at?: string
        }
        Update: {
          candidate_id?: string
          company_id?: string | null
          created_at?: string
          extraction_status?: string
          file_name?: string
          id?: string
          last_evaluated_at?: string | null
          mime_type?: string
          sha256?: string
          size_bytes?: number
          status?: Database["public"]["Enums"]["offer_status"]
          storage_path?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "offer_documents_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string
          id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          email?: string
          full_name?: string
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      verification_evidence: {
        Row: {
          created_at: string
          evidence: string
          id: string
          passed: boolean
          recommendation: string
          result_id: string
          rule_code: string
          rule_name: string
          severity: Database["public"]["Enums"]["severity"]
        }
        Insert: {
          created_at?: string
          evidence: string
          id?: string
          passed: boolean
          recommendation: string
          result_id: string
          rule_code: string
          rule_name: string
          severity: Database["public"]["Enums"]["severity"]
        }
        Update: {
          created_at?: string
          evidence?: string
          id?: string
          passed?: boolean
          recommendation?: string
          result_id?: string
          rule_code?: string
          rule_name?: string
          severity?: Database["public"]["Enums"]["severity"]
        }
        Relationships: [
          {
            foreignKeyName: "verification_evidence_result_id_fkey"
            columns: ["result_id"]
            isOneToOne: false
            referencedRelation: "verification_results"
            referencedColumns: ["id"]
          },
        ]
      }
      verification_requests: {
        Row: {
          company_id: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          document_id: string
          id: string
          requested_by: string
          status: Database["public"]["Enums"]["request_status"]
        }
        Insert: {
          company_id: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          document_id: string
          id?: string
          requested_by: string
          status?: Database["public"]["Enums"]["request_status"]
        }
        Update: {
          company_id?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          document_id?: string
          id?: string
          requested_by?: string
          status?: Database["public"]["Enums"]["request_status"]
        }
        Relationships: [
          {
            foreignKeyName: "verification_requests_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verification_requests_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "offer_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      verification_results: {
        Row: {
          confidence: number
          created_at: string
          document_id: string
          id: string
          status: Database["public"]["Enums"]["offer_status"]
          summary: string
        }
        Insert: {
          confidence: number
          created_at?: string
          document_id: string
          id?: string
          status: Database["public"]["Enums"]["offer_status"]
          summary: string
        }
        Update: {
          confidence?: number
          created_at?: string
          document_id?: string
          id?: string
          status?: Database["public"]["Enums"]["offer_status"]
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "verification_results_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "offer_documents"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_company_member: {
        Args: { _company_id: string; _email: string }
        Returns: undefined
      }
      decide_appeal: {
        Args: { _appeal_id: string; _note: string; _overturn: boolean }
        Returns: undefined
      }
      decide_consent: {
        Args: {
          _approve: boolean
          _days: number
          _document_id: string
          _fields: string[]
          _request_id: string
        }
        Returns: undefined
      }
      get_shared_compensation: { Args: { _request_id: string }; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      list_company_members: {
        Args: { _company_id: string }
        Returns: {
          created_at: string
          email: string
          full_name: string
          id: string
          member_role: string
          user_id: string
        }[]
      }
      moderate_report: {
        Args: {
          _note: string
          _publish_summary: string
          _report_id: string
          _status: Database["public"]["Enums"]["case_status"]
        }
        Returns: undefined
      }
      notify: {
        Args: { _body: string; _link: string; _title: string; _user: string }
        Returns: undefined
      }
      platform_stats: { Args: never; Returns: Json }
      primary_role: { Args: { _user_id: string }; Returns: string }
      register_company: {
        Args: {
          _domain: string
          _evidence: string
          _name: string
          _reg: string
        }
        Returns: string
      }
      remove_company_member: {
        Args: { _member_id: string }
        Returns: undefined
      }
      request_compensation_access: {
        Args: { _candidate_email: string; _fields: string[]; _purpose: string }
        Returns: undefined
      }
      review_company: {
        Args: { _approve: boolean; _note: string; _request_id: string }
        Returns: undefined
      }
      revoke_consent: { Args: { _request_id: string }; Returns: undefined }
      set_company_suspension: {
        Args: { _company_id: string; _note: string; _suspend: boolean }
        Returns: undefined
      }
      store_fraud_ai_review: {
        Args: {
          _evidence_snapshot: Json
          _model: string
          _report_id: string
          _result: Json
        }
        Returns: string
      }
      submit_appeal: {
        Args: { _reason: string; _registry_id: string }
        Returns: undefined
      }
      user_company_ids: { Args: { _admin_only?: boolean }; Returns: string[] }
      write_audit: {
        Args: {
          _action: string
          _actor: string
          _meta?: Json
          _rid: string
          _rtype: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "candidate" | "hr" | "company_admin" | "moderator"
      case_status:
        | "submitted"
        | "under_review"
        | "evidence_required"
        | "substantiated"
        | "unsubstantiated"
        | "inconclusive"
        | "appealed"
        | "closed"
      company_status: "pending" | "verified" | "rejected" | "suspended"
      consent_status: "pending" | "approved" | "rejected" | "revoked"
      fraud_category:
        | "fake_offer"
        | "impersonated_recruiter"
        | "fake_company"
        | "manipulated_salary"
        | "duplicate_document"
        | "fraudulent_communication"
        | "brand_misuse"
      offer_status: "pending" | "verified" | "flagged" | "rejected"
      request_status: "pending" | "confirmed" | "disputed" | "cancelled"
      severity: "low" | "medium" | "high"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["candidate", "hr", "company_admin", "moderator"],
      case_status: [
        "submitted",
        "under_review",
        "evidence_required",
        "substantiated",
        "unsubstantiated",
        "inconclusive",
        "appealed",
        "closed",
      ],
      company_status: ["pending", "verified", "rejected", "suspended"],
      consent_status: ["pending", "approved", "rejected", "revoked"],
      fraud_category: [
        "fake_offer",
        "impersonated_recruiter",
        "fake_company",
        "manipulated_salary",
        "duplicate_document",
        "fraudulent_communication",
        "brand_misuse",
      ],
      offer_status: ["pending", "verified", "flagged", "rejected"],
      request_status: ["pending", "confirmed", "disputed", "cancelled"],
      severity: ["low", "medium", "high"],
    },
  },
} as const
