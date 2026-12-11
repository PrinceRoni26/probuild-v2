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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: number
          payload: Json
          project_id: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: never
          payload?: Json
          project_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: never
          payload?: Json
          project_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      client_formats: {
        Row: {
          created_at: string
          created_by: string
          deleted_at: string | null
          deleted_by: string | null
          file_name: string
          file_size: number
          id: string
          is_active: boolean
          layout: Json
          mime_type: string
          name: string
          storage_path: string
        }
        Insert: {
          created_at?: string
          created_by: string
          deleted_at?: string | null
          deleted_by?: string | null
          file_name: string
          file_size: number
          id?: string
          is_active?: boolean
          layout: Json
          mime_type: string
          name: string
          storage_path: string
        }
        Update: {
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          deleted_by?: string | null
          file_name?: string
          file_size?: number
          id?: string
          is_active?: boolean
          layout?: Json
          mime_type?: string
          name?: string
          storage_path?: string
        }
        Relationships: []
      }
      cost_catalog_items: {
        Row: {
          category: Database["public"]["Enums"]["cost_category"]
          created_at: string
          created_by: string
          id: string
          is_active: boolean
          name: string
          owner_supplied: boolean
          unit: string
          unit_cost: number
          updated_at: string
          version: number
          work_type: string
        }
        Insert: {
          category: Database["public"]["Enums"]["cost_category"]
          created_at?: string
          created_by: string
          id?: string
          is_active?: boolean
          name: string
          owner_supplied?: boolean
          unit: string
          unit_cost: number
          updated_at?: string
          version?: number
          work_type?: string
        }
        Update: {
          category?: Database["public"]["Enums"]["cost_category"]
          created_at?: string
          created_by?: string
          id?: string
          is_active?: boolean
          name?: string
          owner_supplied?: boolean
          unit?: string
          unit_cost?: number
          updated_at?: string
          version?: number
          work_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "cost_catalog_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      estimate_boq_items: {
        Row: {
          estimate_id: string
          id: string
          item_no: string
          notes: string | null
          quantity: number
          scope: string
          sort_order: number
          unit: string
        }
        Insert: {
          estimate_id: string
          id?: string
          item_no: string
          notes?: string | null
          quantity: number
          scope: string
          sort_order?: number
          unit: string
        }
        Update: {
          estimate_id?: string
          id?: string
          item_no?: string
          notes?: string | null
          quantity?: number
          scope?: string
          sort_order?: number
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "estimate_boq_items_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "estimates"
            referencedColumns: ["id"]
          },
        ]
      }
      estimate_files: {
        Row: {
          created_at: string
          detected_total: number | null
          estimate_id: string
          file_name: string
          file_size: number
          id: string
          kind: Database["public"]["Enums"]["estimate_file_kind"]
          mime_type: string
          removed_at: string | null
          removed_by: string | null
          storage_path: string
          total_label: string | null
          uploaded_by: string
        }
        Insert: {
          created_at?: string
          detected_total?: number | null
          estimate_id: string
          file_name: string
          file_size: number
          id?: string
          kind: Database["public"]["Enums"]["estimate_file_kind"]
          mime_type: string
          removed_at?: string | null
          removed_by?: string | null
          storage_path: string
          total_label?: string | null
          uploaded_by: string
        }
        Update: {
          created_at?: string
          detected_total?: number | null
          estimate_id?: string
          file_name?: string
          file_size?: number
          id?: string
          kind?: Database["public"]["Enums"]["estimate_file_kind"]
          mime_type?: string
          removed_at?: string | null
          removed_by?: string | null
          storage_path?: string
          total_label?: string | null
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "estimate_files_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_files_removed_by_fkey"
            columns: ["removed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_files_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      estimate_items: {
        Row: {
          boq_item_id: string
          catalog_item_id: string | null
          category: Database["public"]["Enums"]["cost_category"]
          description: string
          estimate_id: string
          id: string
          item_no: string | null
          line_total: number
          location: string | null
          notes: string | null
          quantity: number
          quote_ref: string | null
          sort_order: number
          subcontractor_name: string | null
          unit: string
          unit_cost: number
        }
        Insert: {
          boq_item_id: string
          catalog_item_id?: string | null
          category: Database["public"]["Enums"]["cost_category"]
          description: string
          estimate_id: string
          id?: string
          item_no?: string | null
          line_total: number
          location: string | null
          notes?: string | null
          quantity: number
          quote_ref?: string | null
          sort_order?: number
          subcontractor_name?: string | null
          unit: string
          unit_cost: number
        }
        Update: {
          boq_item_id?: string
          catalog_item_id?: string | null
          category?: Database["public"]["Enums"]["cost_category"]
          description?: string
          estimate_id?: string
          id?: string
          item_no?: string | null
          line_total?: number
          location?: string | null
          notes?: string | null
          quantity?: number
          quote_ref?: string | null
          sort_order?: number
          subcontractor_name?: string | null
          unit?: string
          unit_cost?: number
        }
        Relationships: [
          {
            foreignKeyName: "estimate_items_boq_item_id_fkey"
            columns: ["boq_item_id"]
            isOneToOne: false
            referencedRelation: "estimate_boq_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_items_catalog_item_id_fkey"
            columns: ["catalog_item_id"]
            isOneToOne: false
            referencedRelation: "cost_catalog_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_items_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "estimates"
            referencedColumns: ["id"]
          },
        ]
      }
      estimates: {
        Row: {
          created_at: string
          created_by: string
          id: string
          terms: string | null
          indirect2_pct: number
          indirect3_applied: boolean
          indirect3_label: string
          indirect3_pct: number
          indirect2_label: string
          indirect1_pct: number
          indirect1_label: string
          exclusions: string | null
          discount: number
          notes: string | null
          project_id: string
          return_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["estimate_status"]
          submitted_at: string | null
          superseded_at: string | null
          total: number
          updated_at: string
          version: number
          vat_mode: Database["public"]["Enums"]["vat_mode"]
          vat_rate: number
        }
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          terms?: string | null
          indirect2_pct?: number
          indirect3_applied?: boolean
          indirect3_label?: string
          indirect3_pct?: number
          indirect2_label?: string
          indirect1_pct?: number
          indirect1_label?: string
          exclusions?: string | null
          discount?: number
          notes?: string | null
          project_id: string
          return_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["estimate_status"]
          submitted_at?: string | null
          superseded_at?: string | null
          total?: number
          updated_at?: string
          version?: number
          vat_mode?: Database["public"]["Enums"]["vat_mode"]
          vat_rate?: number
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          terms?: string | null
          indirect2_pct?: number
          indirect3_applied?: boolean
          indirect3_label?: string
          indirect3_pct?: number
          indirect2_label?: string
          indirect1_pct?: number
          indirect1_label?: string
          exclusions?: string | null
          discount?: number
          notes?: string | null
          project_id?: string
          return_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["estimate_status"]
          submitted_at?: string | null
          superseded_at?: string | null
          total?: number
          updated_at?: string
          version?: number
          vat_mode?: Database["public"]["Enums"]["vat_mode"]
          vat_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "estimates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimates_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimates_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_allocations: {
        Row: {
          amount: number
          boq_item_id: string
          estimate_item_id: string | null
          expense_id: string
          id: string
        }
        Insert: {
          amount: number
          boq_item_id: string
          estimate_item_id?: string | null
          expense_id: string
          id?: string
        }
        Update: {
          amount?: number
          boq_item_id?: string
          estimate_item_id?: string | null
          expense_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "expense_allocations_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_allocations_boq_item_id_fkey"
            columns: ["boq_item_id"]
            isOneToOne: false
            referencedRelation: "estimate_boq_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_allocations_estimate_item_id_fkey"
            columns: ["estimate_item_id"]
            isOneToOne: false
            referencedRelation: "estimate_items"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount: number
          category: Database["public"]["Enums"]["expense_category"]
          created_at: string
          created_by: string
          description: string | null
          expense_date: string
          expense_no: number
          id: string
          notes: string | null
          payee: string | null
          period_end: string | null
          period_start: string | null
          project_id: string | null
          proof_file_name: string
          proof_mime_type: string
          proof_path: string
          reference_no: string | null
          return_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["expense_status"]
          submitted_at: string
          updated_at: string
          version: number
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
          worker_count: number | null
        }
        Insert: {
          amount: number
          category: Database["public"]["Enums"]["expense_category"]
          created_at?: string
          created_by: string
          description?: string | null
          expense_date: string
          expense_no?: number
          id?: string
          notes?: string | null
          payee?: string | null
          period_end?: string | null
          period_start?: string | null
          project_id?: string | null
          proof_file_name: string
          proof_mime_type: string
          proof_path: string
          reference_no?: string | null
          return_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["expense_status"]
          submitted_at?: string
          updated_at?: string
          version?: number
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
          worker_count?: number | null
        }
        Update: {
          amount?: number
          category?: Database["public"]["Enums"]["expense_category"]
          created_at?: string
          created_by?: string
          description?: string | null
          expense_date?: string
          expense_no?: number
          id?: string
          notes?: string | null
          payee?: string | null
          period_end?: string | null
          period_start?: string | null
          project_id?: string | null
          proof_file_name?: string
          proof_mime_type?: string
          proof_path?: string
          reference_no?: string | null
          return_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["expense_status"]
          submitted_at?: string
          updated_at?: string
          version?: number
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
          worker_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "expenses_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      gmea_collection_receipts: {
        Row: {
          amount: number
          id: string
          method: string
          notes: string
          project_id: string
          received_date: string
          recorded_at: string
          recorded_by: string
          reference_number: string
          status: string
          term_id: string
          void_reason: string
          voided_at: string | null
          voided_by: string | null
        }
        Insert: {
          amount: number
          id: string
          method?: string
          notes?: string
          project_id: string
          received_date: string
          recorded_at?: string
          recorded_by: string
          reference_number?: string
          status?: string
          term_id: string
          void_reason?: string
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          amount?: number
          id?: string
          method?: string
          notes?: string
          project_id?: string
          received_date?: string
          recorded_at?: string
          recorded_by?: string
          reference_number?: string
          status?: string
          term_id?: string
          void_reason?: string
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gmea_collection_receipts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "gmea_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmea_collection_receipts_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmea_collection_receipts_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "gmea_collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmea_collection_receipts_voided_by_fkey"
            columns: ["voided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      gmea_collections: {
        Row: {
          created_at: string
          data: Json
          id: string
          project_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          data: Json
          id: string
          project_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          data?: Json
          id?: string
          project_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gmea_collections_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "gmea_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      gmea_expense_notifications: {
        Row: {
          created_at: string
          expense_id: string
          id: string
          project_id: string
          read_at: string | null
          recipient_id: string
        }
        Insert: {
          created_at?: string
          expense_id: string
          id?: string
          project_id: string
          read_at?: string | null
          recipient_id: string
        }
        Update: {
          created_at?: string
          expense_id?: string
          id?: string
          project_id?: string
          read_at?: string | null
          recipient_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gmea_expense_notifications_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "gmea_expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmea_expense_notifications_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "gmea_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmea_expense_notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      gmea_expense_options: {
        Row: {
          created_at: string
          field: string
          id: string
          value: string
        }
        Insert: {
          created_at?: string
          field: string
          id?: string
          value: string
        }
        Update: {
          created_at?: string
          field?: string
          id?: string
          value?: string
        }
        Relationships: []
      }
      gmea_expenses: {
        Row: {
          created_at: string
          data: Json
          id: string
          project_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          data: Json
          id: string
          project_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          data?: Json
          id?: string
          project_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gmea_expenses_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "gmea_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      gmea_operation_expenses: {
        Row: {
          amount: number
          category: string
          created_at: string
          created_by: string
          date: string
          description: string
          id: string
          method: string
          notes: string
          payee: string
          reference: string
          updated_at: string
          updated_by: string
          version: number
        }
        Insert: {
          amount: number
          category: string
          created_at?: string
          created_by: string
          date: string
          description: string
          id: string
          method?: string
          notes?: string
          payee?: string
          reference?: string
          updated_at?: string
          updated_by: string
          version?: number
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          created_by?: string
          date?: string
          description?: string
          id?: string
          method?: string
          notes?: string
          payee?: string
          reference?: string
          updated_at?: string
          updated_by?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "gmea_operation_expenses_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmea_operation_expenses_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      gmea_partners: {
        Row: {
          created_at: string
          data: Json
          id: string
          project_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          data: Json
          id: string
          project_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          data?: Json
          id?: string
          project_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gmea_partners_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "gmea_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      gmea_projects: {
        Row: {
          client: string
          color: string
          completed_at: string | null
          completed_by: string | null
          contract_amount: number
          created_at: string
          created_by: string | null
          duration: string
          id: string
          location: string
          name: string
          status: string
          tax_rate: number
          title: string
          updated_at: string
          updated_by: string | null
          version: number
        }
        Insert: {
          client?: string
          color?: string
          completed_at?: string | null
          completed_by?: string | null
          contract_amount?: number
          created_at?: string
          created_by?: string | null
          duration: string
          id?: string
          location: string
          name: string
          status?: string
          tax_rate?: number
          title?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          client?: string
          color?: string
          completed_at?: string | null
          completed_by?: string | null
          contract_amount?: number
          created_at?: string
          created_by?: string | null
          duration?: string
          id?: string
          location?: string
          name?: string
          status?: string
          tax_rate?: number
          title?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "gmea_projects_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmea_projects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmea_projects_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      gmea_rental_customer_income: {
        Row: {
          client: string
          created_at: string
          created_by: string
          id: string
          location: string
          payments: Json
          service: string
          total_amount: number
          updated_at: string
          version: number
        }
        Insert: {
          client: string
          created_at?: string
          created_by: string
          id: string
          location: string
          payments?: Json
          service?: string
          total_amount: number
          updated_at?: string
          version?: number
        }
        Update: {
          client?: string
          created_at?: string
          created_by?: string
          id?: string
          location?: string
          payments?: Json
          service?: string
          total_amount?: number
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "gmea_rental_customer_income_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      gmea_rental_equipment: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          default_rate: number | null
          description: string
          equipment_type: string
          id: string
          is_active: boolean
          name: string
          notes: string
          plate_number: string
          rate_unit: string | null
          serial_number: string
          status: string
          updated_at: string
          updated_by: string | null
          version: number
        }
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          default_rate?: number | null
          description?: string
          equipment_type?: string
          id?: string
          is_active?: boolean
          name: string
          notes?: string
          plate_number?: string
          rate_unit?: string | null
          serial_number?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          default_rate?: number | null
          description?: string
          equipment_type?: string
          id?: string
          is_active?: boolean
          name?: string
          notes?: string
          plate_number?: string
          rate_unit?: string | null
          serial_number?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "gmea_rental_equipment_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmea_rental_equipment_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      gmea_rental_expense_categories: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      gmea_rental_expense_notifications: {
        Row: {
          created_at: string
          expense_id: string
          id: string
          read_at: string | null
          recipient_id: string
          rental_id: string | null
        }
        Insert: {
          created_at?: string
          expense_id: string
          id?: string
          read_at?: string | null
          recipient_id: string
          rental_id?: string | null
        }
        Update: {
          created_at?: string
          expense_id?: string
          id?: string
          read_at?: string | null
          recipient_id?: string
          rental_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gmea_rental_expense_notifications_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "gmea_rental_expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmea_rental_expense_notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmea_rental_expense_notifications_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "gmea_rentals"
            referencedColumns: ["id"]
          },
        ]
      }
      gmea_rental_expenses: {
        Row: {
          amount: number
          category_id: string
          created_at: string
          created_by: string
          description: string
          equipment_id: string | null
          expense_date: string
          id: string
          income_record_id: string | null
          invoice_number: string
          method: string
          notes: string
          refunded_amount: number
          rental_id: string | null
          supplier: string
          updated_at: string
          updated_by: string
          vat_mode: string
          vat_rate: number
          version: number
        }
        Insert: {
          amount: number
          category_id: string
          created_at?: string
          created_by: string
          description: string
          equipment_id?: string | null
          expense_date: string
          id?: string
          income_record_id?: string | null
          invoice_number?: string
          method?: string
          notes?: string
          refunded_amount?: number
          rental_id?: string | null
          supplier?: string
          updated_at?: string
          updated_by: string
          vat_mode?: string
          vat_rate?: number
          version?: number
        }
        Update: {
          amount?: number
          category_id?: string
          created_at?: string
          created_by?: string
          description?: string
          equipment_id?: string | null
          expense_date?: string
          id?: string
          income_record_id?: string | null
          invoice_number?: string
          method?: string
          notes?: string
          refunded_amount?: number
          rental_id?: string | null
          supplier?: string
          updated_at?: string
          updated_by?: string
          vat_mode?: string
          vat_rate?: number
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "gmea_rental_expenses_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "gmea_rental_expense_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmea_rental_expenses_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmea_rental_expenses_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "gmea_rental_equipment"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmea_rental_expenses_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "gmea_rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmea_rental_expenses_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      gmea_rental_historical_income: {
        Row: {
          amount: number
          created_at: string
          created_by: string
          id: string
          income_month: string
          notes: string
          source_cell: string
          source_fingerprint: string
          source_sheet: string
        }
        Insert: {
          amount: number
          created_at?: string
          created_by: string
          id: string
          income_month: string
          notes?: string
          source_cell: string
          source_fingerprint: string
          source_sheet: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string
          id?: string
          income_month?: string
          notes?: string
          source_cell?: string
          source_fingerprint?: string
          source_sheet?: string
        }
        Relationships: [
          {
            foreignKeyName: "gmea_rental_historical_income_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      gmea_rental_history_import_ledger: {
        Row: {
          id: string
          imported_at: string
          imported_by: string
          record_kind: string
          source_fingerprint: string
          source_locator: string
          source_payload: Json
          target_id: string
        }
        Insert: {
          id?: string
          imported_at?: string
          imported_by: string
          record_kind: string
          source_fingerprint: string
          source_locator: string
          source_payload: Json
          target_id: string
        }
        Update: {
          id?: string
          imported_at?: string
          imported_by?: string
          record_kind?: string
          source_fingerprint?: string
          source_locator?: string
          source_payload?: Json
          target_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gmea_rental_history_import_ledger_imported_by_fkey"
            columns: ["imported_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      gmea_rental_income_imports: {
        Row: {
          imported_at: string
          imported_by: string
          parser_version: number
          records: Json
          source_hash: string
          source_name: string
          source_snapshot: Json
        }
        Insert: {
          imported_at?: string
          imported_by: string
          parser_version: number
          records: Json
          source_hash: string
          source_name: string
          source_snapshot: Json
        }
        Update: {
          imported_at?: string
          imported_by?: string
          parser_version?: number
          records?: Json
          source_hash?: string
          source_name?: string
          source_snapshot?: Json
        }
        Relationships: [
          {
            foreignKeyName: "gmea_rental_income_imports_imported_by_fkey"
            columns: ["imported_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      gmea_rental_items: {
        Row: {
          created_at: string
          equipment_id: string
          equipment_name: string
          id: string
          notes: string
          quantity: number
          rate: number
          rate_unit: string
          rental_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          equipment_id: string
          equipment_name: string
          id?: string
          notes?: string
          quantity?: number
          rate?: number
          rate_unit?: string
          rental_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          equipment_id?: string
          equipment_name?: string
          id?: string
          notes?: string
          quantity?: number
          rate?: number
          rate_unit?: string
          rental_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gmea_rental_items_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "gmea_rental_equipment"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmea_rental_items_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "gmea_rentals"
            referencedColumns: ["id"]
          },
        ]
      }
      gmea_rental_payments: {
        Row: {
          amount: number
          id: string
          method: string
          notes: string
          payment_date: string
          payment_type: string
          recorded_at: string
          recorded_by: string
          reference_number: string
          rental_id: string
          status: string
          void_reason: string
          voided_at: string | null
          voided_by: string | null
        }
        Insert: {
          amount: number
          id?: string
          method?: string
          notes?: string
          payment_date: string
          payment_type?: string
          recorded_at?: string
          recorded_by: string
          reference_number?: string
          rental_id: string
          status?: string
          void_reason?: string
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          amount?: number
          id?: string
          method?: string
          notes?: string
          payment_date?: string
          payment_type?: string
          recorded_at?: string
          recorded_by?: string
          reference_number?: string
          rental_id?: string
          status?: string
          void_reason?: string
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gmea_rental_payments_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmea_rental_payments_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "gmea_rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmea_rental_payments_voided_by_fkey"
            columns: ["voided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      gmea_rental_worker_assignments: {
        Row: {
          assigned_from: string
          assigned_until: string | null
          created_at: string
          equipment_id: string | null
          id: string
          notes: string
          rate: number
          rental_id: string
          status: string
          updated_at: string
          worker_id: string
        }
        Insert: {
          assigned_from: string
          assigned_until?: string | null
          created_at?: string
          equipment_id?: string | null
          id?: string
          notes?: string
          rate?: number
          rental_id: string
          status?: string
          updated_at?: string
          worker_id: string
        }
        Update: {
          assigned_from?: string
          assigned_until?: string | null
          created_at?: string
          equipment_id?: string | null
          id?: string
          notes?: string
          rate?: number
          rental_id?: string
          status?: string
          updated_at?: string
          worker_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gmea_rental_worker_assignments_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "gmea_rental_equipment"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmea_rental_worker_assignments_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "gmea_rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmea_rental_worker_assignments_worker_id_fkey"
            columns: ["worker_id"]
            isOneToOne: false
            referencedRelation: "gmea_rental_workers"
            referencedColumns: ["id"]
          },
        ]
      }
      gmea_rental_workers: {
        Row: {
          contact_number: string
          created_at: string
          created_by: string | null
          default_rate: number
          full_name: string
          id: string
          role_name: string
          status: string
          updated_at: string
          updated_by: string | null
          version: number
          worker_code: string | null
        }
        Insert: {
          contact_number?: string
          created_at?: string
          created_by?: string | null
          default_rate?: number
          full_name: string
          id?: string
          role_name?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
          worker_code?: string | null
        }
        Update: {
          contact_number?: string
          created_at?: string
          created_by?: string | null
          default_rate?: number
          full_name?: string
          id?: string
          role_name?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
          worker_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gmea_rental_workers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmea_rental_workers_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      gmea_rentals: {
        Row: {
          actual_return_date: string | null
          created_at: string
          created_by: string | null
          customer_address: string
          customer_contact: string
          customer_name: string
          expected_return_date: string | null
          id: string
          notes: string
          rental_number: string
          site_location: string
          start_date: string
          status: string
          updated_at: string
          updated_by: string | null
          version: number
        }
        Insert: {
          actual_return_date?: string | null
          created_at?: string
          created_by?: string | null
          customer_address?: string
          customer_contact?: string
          customer_name: string
          expected_return_date?: string | null
          id?: string
          notes?: string
          rental_number: string
          site_location?: string
          start_date: string
          status?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          actual_return_date?: string | null
          created_at?: string
          created_by?: string | null
          customer_address?: string
          customer_contact?: string
          customer_name?: string
          expected_return_date?: string | null
          id?: string
          notes?: string
          rental_number?: string
          site_location?: string
          start_date?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "gmea_rentals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gmea_rentals_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          href: string | null
          id: string
          kind: string
          project_id: string | null
          pushed_at: string | null
          read_at: string | null
          recipient_phone: string | null
          recipient_user: string | null
          request_id: string | null
          title: string
          tone: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          href?: string | null
          id?: string
          kind: string
          project_id?: string | null
          pushed_at?: string | null
          read_at?: string | null
          recipient_phone?: string | null
          recipient_user?: string | null
          request_id?: string | null
          title: string
          tone?: string
        }
        Update: {
          body?: string | null
          created_at?: string
          href?: string | null
          id?: string
          kind?: string
          project_id?: string | null
          pushed_at?: string | null
          read_at?: string | null
          recipient_phone?: string | null
          recipient_user?: string | null
          request_id?: string | null
          title?: string
          tone?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_recipient_user_fkey"
            columns: ["recipient_user"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      material_notes: {
        Row: {
          body: string
          catalog_item_id: string
          created_at: string
          id: string
          owner_id: string
          updated_at: string
          version: number
        }
        Insert: {
          body?: string
          catalog_item_id: string
          created_at?: string
          id?: string
          owner_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          body?: string
          catalog_item_id?: string
          created_at?: string
          id?: string
          owner_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      overtime_requests: {
        Row: {
          cancelled_at: string | null
          created_at: string
          end_time: string
          hours: number
          id: string
          project_id: string | null
          reason: string
          request_no: number
          requester_id: string
          return_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          start_time: string
          status: string
          updated_at: string
          version: number
          work_date: string
        }
        Insert: {
          cancelled_at?: string | null
          created_at?: string
          end_time: string
          hours: number
          id?: string
          project_id?: string | null
          reason: string
          request_no?: number
          requester_id: string
          return_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_time: string
          status?: string
          updated_at?: string
          version?: number
          work_date: string
        }
        Update: {
          cancelled_at?: string | null
          created_at?: string
          end_time?: string
          hours?: number
          id?: string
          project_id?: string | null
          reason?: string
          request_no?: number
          requester_id?: string
          return_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_time?: string
          status?: string
          updated_at?: string
          version?: number
          work_date?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          decisions_cleared_at: string | null
          full_name: string
          id: string
          job_title: string | null
          is_active: boolean
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          username: string
          version: number
        }
        Insert: {
          created_at?: string
          decisions_cleared_at?: string | null
          full_name: string
          id: string
          job_title?: string | null
          is_active?: boolean
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          username: string
          version?: number
        }
        Update: {
          created_at?: string
          decisions_cleared_at?: string | null
          full_name?: string
          id?: string
          job_title?: string | null
          is_active?: boolean
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          username?: string
          version?: number
        }
        Relationships: []
      }
      progress_updates: {
        Row: {
          created_at: string
          id: string
          overall_percent: number
          progress_date: string
          project_id: string
          remarks: string | null
          submitted_by: string
          summary: string
          updated_at: string
          version: number
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          overall_percent: number
          progress_date: string
          project_id: string
          remarks?: string | null
          submitted_by: string
          summary: string
          updated_at?: string
          version?: number
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          overall_percent?: number
          progress_date?: string
          project_id?: string
          remarks?: string | null
          submitted_by?: string
          summary?: string
          updated_at?: string
          version?: number
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "progress_updates_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "progress_updates_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "progress_updates_voided_by_fkey"
            columns: ["voided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      project_documents: {
        Row: {
          category: Database["public"]["Enums"]["document_category"]
          created_at: string
          file_name: string
          file_size: number
          id: string
          mime_type: string
          project_id: string
          remove_reason: string | null
          removed_at: string | null
          removed_by: string | null
          storage_path: string
          uploaded_by: string
        }
        Insert: {
          category?: Database["public"]["Enums"]["document_category"]
          created_at?: string
          file_name: string
          file_size: number
          id?: string
          mime_type: string
          project_id: string
          remove_reason?: string | null
          removed_at?: string | null
          removed_by?: string | null
          storage_path: string
          uploaded_by: string
        }
        Update: {
          category?: Database["public"]["Enums"]["document_category"]
          created_at?: string
          file_name?: string
          file_size?: number
          id?: string
          mime_type?: string
          project_id?: string
          remove_reason?: string | null
          removed_at?: string | null
          removed_by?: string | null
          storage_path?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_documents_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_documents_removed_by_fkey"
            columns: ["removed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_documents_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          activated_at: string | null
          approved_estimate_id: string | null
          budget_ceiling: number | null
          client_name: string | null
          completed_at: string | null
          created_at: string
          created_by: string
          description: string | null
          end_date: string | null
          estimate_engineer_id: string
          id: string
          location: string
          name: string
          site_engineer_id: string | null
          start_date: string | null
          status: Database["public"]["Enums"]["project_status"]
          updated_at: string
          vat_mode: Database["public"]["Enums"]["vat_mode"]
          vat_rate: number
          version: number
        }
        Insert: {
          activated_at?: string | null
          approved_estimate_id?: string | null
          budget_ceiling?: number | null
          client_name?: string | null
          completed_at?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          end_date?: string | null
          estimate_engineer_id: string
          id?: string
          location: string
          name: string
          site_engineer_id?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["project_status"]
          updated_at?: string
          vat_mode?: Database["public"]["Enums"]["vat_mode"]
          vat_rate?: number
          version?: number
        }
        Update: {
          activated_at?: string | null
          approved_estimate_id?: string | null
          budget_ceiling?: number | null
          client_name?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          end_date?: string | null
          estimate_engineer_id?: string
          id?: string
          location?: string
          name?: string
          site_engineer_id?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["project_status"]
          updated_at?: string
          vat_mode?: Database["public"]["Enums"]["vat_mode"]
          vat_rate?: number
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "projects_approved_estimate_fk"
            columns: ["approved_estimate_id"]
            isOneToOne: false
            referencedRelation: "estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_estimate_engineer_id_fkey"
            columns: ["estimate_engineer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_site_engineer_id_fkey"
            columns: ["site_engineer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      public_site_events: {
        Row: {
          body: string | null
          created_at: string
          id: string
          kind: string
          project_id: string
          request_id: string
          request_no: number
          title: string
          tone: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          kind: string
          project_id: string
          request_id: string
          request_no: number
          title: string
          tone?: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          kind?: string
          project_id?: string
          request_id?: string
          request_no?: number
          title?: string
          tone?: string
        }
        Relationships: [
          {
            foreignKeyName: "public_site_events_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_deliveries: {
        Row: {
          condition: Database["public"]["Enums"]["delivery_condition"]
          created_at: string
          delivery_date: string
          id: string
          notes: string | null
          order_id: string
          project_id: string
          quantity: number
          received_by: string
        }
        Insert: {
          condition: Database["public"]["Enums"]["delivery_condition"]
          created_at?: string
          delivery_date: string
          id?: string
          notes?: string | null
          order_id: string
          project_id: string
          quantity: number
          received_by: string
        }
        Update: {
          condition?: Database["public"]["Enums"]["delivery_condition"]
          created_at?: string
          delivery_date?: string
          id?: string
          notes?: string | null
          order_id?: string
          project_id?: string
          quantity?: number
          received_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_deliveries_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_deliveries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_deliveries_received_by_fkey"
            columns: ["received_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          approval_reasons: string[]
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          ceo_approved_at: string | null
          ceo_approved_by: string | null
          close_reason: string | null
          closed_short: boolean
          created_at: string
          id: string
          notes: string | null
          order_no: number
          po_issued_at: string | null
          project_id: string
          purchaser_id: string
          quantity: number
          quotation_ref: string
          request_id: string
          return_reason: string | null
          settled_at: string | null
          status: Database["public"]["Enums"]["purchase_order_status"]
          supplier_name: string
          total_price: number
          unit_price: number
          updated_at: string
          version: number
        }
        Insert: {
          approval_reasons?: string[]
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          ceo_approved_at?: string | null
          ceo_approved_by?: string | null
          close_reason?: string | null
          closed_short?: boolean
          created_at?: string
          id?: string
          notes?: string | null
          order_no?: number
          po_issued_at?: string | null
          project_id: string
          purchaser_id: string
          quantity: number
          quotation_ref: string
          request_id: string
          return_reason?: string | null
          settled_at?: string | null
          status: Database["public"]["Enums"]["purchase_order_status"]
          supplier_name: string
          total_price: number
          unit_price: number
          updated_at?: string
          version?: number
        }
        Update: {
          approval_reasons?: string[]
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          ceo_approved_at?: string | null
          ceo_approved_by?: string | null
          close_reason?: string | null
          closed_short?: boolean
          created_at?: string
          id?: string
          notes?: string | null
          order_no?: number
          po_issued_at?: string | null
          project_id?: string
          purchaser_id?: string
          quantity?: number
          quotation_ref?: string
          request_id?: string
          return_reason?: string | null
          settled_at?: string | null
          status?: Database["public"]["Enums"]["purchase_order_status"]
          supplier_name?: string
          total_price?: number
          unit_price?: number
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_ceo_approved_by_fkey"
            columns: ["ceo_approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_purchaser_id_fkey"
            columns: ["purchaser_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "purchase_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_order_pos: {
        Row: {
          balance_due_date: string | null
          created_at: string
          credit_days: number | null
          downpayment: number | null
          file_name: string
          file_path: string
          id: string
          mime_type: string
          order_id: string
          payment_terms: Database["public"]["Enums"]["po_payment_terms"]
          po_date: string
          po_number: string
          project_id: string
          replace_reason: string | null
          replaced_at: string | null
          replaced_by: string | null
          uploaded_by: string
        }
        Insert: {
          balance_due_date?: string | null
          created_at?: string
          credit_days?: number | null
          downpayment?: number | null
          file_name: string
          file_path: string
          id?: string
          mime_type: string
          order_id: string
          payment_terms: Database["public"]["Enums"]["po_payment_terms"]
          po_date: string
          po_number: string
          project_id: string
          replace_reason?: string | null
          replaced_at?: string | null
          replaced_by?: string | null
          uploaded_by: string
        }
        Update: {
          balance_due_date?: string | null
          created_at?: string
          credit_days?: number | null
          downpayment?: number | null
          file_name?: string
          file_path?: string
          id?: string
          mime_type?: string
          order_id?: string
          payment_terms?: Database["public"]["Enums"]["po_payment_terms"]
          po_date?: string
          po_number?: string
          project_id?: string
          replace_reason?: string | null
          replaced_at?: string | null
          replaced_by?: string | null
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_pos_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_pos_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          method: Database["public"]["Enums"]["payment_method"]
          notes: string | null
          or_number: string
          order_id: string
          paid_on: string
          project_id: string
          receipt_file_name: string
          receipt_mime_type: string
          receipt_path: string
          recorded_by: string
          updated_at: string
          version: number
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          method: Database["public"]["Enums"]["payment_method"]
          notes?: string | null
          or_number: string
          order_id: string
          paid_on: string
          project_id: string
          receipt_file_name: string
          receipt_mime_type: string
          receipt_path: string
          recorded_by: string
          updated_at?: string
          version?: number
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          method?: Database["public"]["Enums"]["payment_method"]
          notes?: string | null
          or_number?: string
          order_id?: string
          paid_on?: string
          project_id?: string
          receipt_file_name?: string
          receipt_mime_type?: string
          receipt_path?: string
          recorded_by?: string
          updated_at?: string
          version?: number
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "purchase_payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_payments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_request_photos: {
        Row: {
          created_at: string
          file_name: string
          id: string
          mime_type: string
          request_id: string
          size_bytes: number
          storage_path: string
        }
        Insert: {
          created_at?: string
          file_name: string
          id?: string
          mime_type: string
          request_id: string
          size_bytes: number
          storage_path: string
        }
        Update: {
          created_at?: string
          file_name?: string
          id?: string
          mime_type?: string
          request_id?: string
          size_bytes?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_request_photos_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "purchase_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_requests: {
        Row: {
          above_estimate: boolean
          above_estimate_reason: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          close_reason: string | null
          closed_at: string | null
          closed_by: string | null
          created_at: string
          estimate_item_id: string | null
          estimated_unit_cost: number | null
          id: string
          item_name: string
          needed_by: string
          notes: string | null
          photo_count: number
          priority: Database["public"]["Enums"]["purchase_priority"]
          project_id: string
          purchaser_id: string
          quantity: number
          request_no: number
          requested_by: string | null
          requester_name: string | null
          requester_phone: string | null
          return_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          source: string
          status: Database["public"]["Enums"]["purchase_request_status"]
          unit: string
          updated_at: string
          version: number
        }
        Insert: {
          above_estimate?: boolean
          above_estimate_reason?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          close_reason?: string | null
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          estimate_item_id?: string | null
          estimated_unit_cost?: number | null
          id?: string
          item_name: string
          needed_by: string
          notes?: string | null
          photo_count?: number
          priority?: Database["public"]["Enums"]["purchase_priority"]
          project_id: string
          purchaser_id: string
          quantity: number
          request_no?: number
          requested_by?: string | null
          requester_name?: string | null
          requester_phone?: string | null
          return_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source?: string
          status?: Database["public"]["Enums"]["purchase_request_status"]
          unit: string
          updated_at?: string
          version?: number
        }
        Update: {
          above_estimate?: boolean
          above_estimate_reason?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          close_reason?: string | null
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          estimate_item_id?: string | null
          estimated_unit_cost?: number | null
          id?: string
          item_name?: string
          needed_by?: string
          notes?: string | null
          photo_count?: number
          priority?: Database["public"]["Enums"]["purchase_priority"]
          project_id?: string
          purchaser_id?: string
          quantity?: number
          request_no?: number
          requested_by?: string | null
          requester_name?: string | null
          requester_phone?: string | null
          return_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source?: string
          status?: Database["public"]["Enums"]["purchase_request_status"]
          unit?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_requests_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_requests_closed_by_fkey"
            columns: ["closed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_requests_estimate_item_id_fkey"
            columns: ["estimate_item_id"]
            isOneToOne: false
            referencedRelation: "estimate_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_requests_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_requests_purchaser_id_fkey"
            columns: ["purchaser_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          phone: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          phone?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          phone?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_record_password_reset: { Args: { p_id: string }; Returns: undefined }
      admin_record_user_created: { Args: { p_id: string }; Returns: undefined }
      admin_update_user: {
        Args: { p_full_name: string; p_id: string; p_is_active: boolean; p_role: Database["public"]["Enums"]["app_role"]; p_version: number }
        Returns: undefined
      }
      cancel_overtime_request: { Args: { p_id: string; p_version: number }; Returns: undefined }
      overtime_hours: { Args: { p_end: string; p_start: string }; Returns: number }
      review_overtime_request: { Args: { p_decision: string; p_id: string; p_reason: string; p_version: number }; Returns: undefined }
      delete_client_format: {
        Args: { p_id: string }
        Returns: string
      }
      save_client_format: {
        Args: {
          p_file_name: string
          p_file_size: number
          p_layout: Json
          p_mime_type: string
          p_name: string
          p_storage_path: string
        }
        Returns: string
      }
      save_overtime_request: {
        Args: { p_end: string; p_id: string | null; p_project_id: string | null; p_reason: string; p_start: string; p_version: number | null; p_work_date: string }
        Returns: string
      }
      activate_project: {
        Args: { p_id: string; p_site_engineer_id: string; p_version: number }
        Returns: undefined
      }
      can_read_gmea: { Args: never; Returns: boolean }
      clear_recent_decisions: { Args: never; Returns: string }
      can_read_gmea_rentals: { Args: never; Returns: boolean }
      can_read_project: { Args: { p_project_id: string }; Returns: boolean }
      can_upload_project_document: {
        Args: { p_project_id: string }
        Returns: boolean
      }
      cancel_purchase_order: {
        Args: { p_id: string; p_reason: string; p_version: number }
        Returns: undefined
      }
      cancel_purchase_request: {
        Args: { p_id: string; p_reason: string; p_version: number }
        Returns: undefined
      }
      cancel_site_purchase_request: {
        Args: {
          p_id: string
          p_name: string
          p_phone: string
          p_reason: string
          p_version: number
        }
        Returns: undefined
      }
      check_order_fields: {
        Args: {
          p_quantity: number
          p_quote_ref: string
          p_supplier: string
          p_unit_price: number
        }
        Returns: undefined
      }
      check_request_fields: {
        Args: {
          p_above_reason: string
          p_estimate_item_id: string
          p_exclude_request: string
          p_needed_by: string
          p_project: Database["public"]["Tables"]["projects"]["Row"]
          p_purchaser_id: string
          p_quantity: number
        }
        Returns: Record<string, unknown>
      }
      check_site_rate: { Args: { p_phone: string }; Returns: undefined }
      check_site_sender: {
        Args: { p_name: string; p_phone: string }
        Returns: string
      }
      claim_pending_pushes: { Args: { p_limit?: number }; Returns: Json }
      close_order_short: {
        Args: { p_id: string; p_reason: string; p_version: number }
        Returns: undefined
      }
      close_purchase_request: {
        Args: { p_id: string; p_reason: string; p_version: number }
        Returns: undefined
      }
      create_gmea_customer_expense: {
        Args: { p_actor: string; p_command: Json; p_record: string }
        Returns: string
      }
      create_progress_update: {
        Args: {
          p_overall_percent: number
          p_progress_date: string
          p_project_id: string
          p_remarks: string
          p_summary: string
        }
        Returns: string
      }
      create_project: {
        Args: {
          p_client_name: string
          p_description: string
          p_end_date: string | null
          p_location: string
          p_name: string
          p_start_date: string | null
        }
        Returns: string
      }
      create_purchase_order: {
        Args: {
          p_notes: string
          p_quantity: number
          p_quotation_ref: string
          p_request_id: string
          p_supplier_name: string
          p_unit_price: number
        }
        Returns: string
      }
      create_purchase_request: {
        Args: {
          p_above_reason: string
          p_estimate_item_id: string
          p_item_name: string
          p_needed_by: string
          p_notes: string
          p_priority: Database["public"]["Enums"]["purchase_priority"]
          p_project_id: string
          p_purchaser_id: string
          p_quantity: number
          p_unit: string
        }
        Returns: string
      }
      current_app_role: {
        Args: never
        Returns: Database["public"]["Enums"]["app_role"]
      }
      default_purchaser_id: { Args: never; Returns: string }
      delete_push_subscription: {
        Args: { p_endpoint: string }
        Returns: undefined
      }
      discard_estimate: {
        Args: { p_id: string; p_version: number }
        Returns: undefined
      }
      gmea_audit: {
        Args: {
          p_action: string
          p_entity: string
          p_id: string
          p_payload?: Json
        }
        Returns: undefined
      }
      gmea_create_customer_expense: {
        Args: { p_command: Json; p_record: string }
        Returns: string
      }
      gmea_delete_operation_expense: {
        Args: { p_id: string; p_version: number }
        Returns: string
      }
      gmea_delete_rental_record: {
        Args: { p_id: string; p_kind: string; p_version: number }
        Returns: string
      }
      gmea_edit_customer_income: {
        Args: {
          p_charge: number
          p_client: string
          p_id: string
          p_location: string
          p_remove: boolean
          p_service: string
          p_version: number
        }
        Returns: string
      }
      gmea_import_customer_income: { Args: { p_batch: Json }; Returns: string }
      gmea_import_rental_history_record: {
        Args: { p_record: Json }
        Returns: string
      }
      gmea_mark_expense_viewed: {
        Args: { p_expense: string; p_project: string }
        Returns: undefined
      }
      gmea_mark_rental_expense_notifications_read: {
        Args: { p_expense_ids: string[] }
        Returns: undefined
      }
      gmea_mark_rental_expense_viewed: {
        Args: { p_expense: string }
        Returns: undefined
      }
      gmea_mutate_project: {
        Args: { p_command: Json; p_project: string; p_version: number }
        Returns: string
      }
      gmea_mutate_rental: {
        Args: { p_command: Json; p_rental: string; p_version: number }
        Returns: string
      }
      gmea_mutate_rental_assignment: {
        Args: { p_command: Json; p_rental: string; p_version: number }
        Returns: string
      }
      gmea_mutate_rental_collection: {
        Args: { p_command: Json; p_rental: string; p_version: number }
        Returns: string
      }
      gmea_mutate_rental_equipment: {
        Args: { p_command: Json; p_equipment: string; p_version: number }
        Returns: string
      }
      gmea_mutate_rental_expense: {
        Args: { p_command: Json; p_expense: string; p_version: number }
        Returns: string
      }
      gmea_mutate_rental_worker: {
        Args: { p_command: Json; p_version: number; p_worker: string }
        Returns: string
      }
      gmea_remember_input_options: {
        Args: { p_options: Json }
        Returns: undefined
      }
      gmea_replace_income_import_records: {
        Args: {
          p_expected_revision: string
          p_records: Json
          p_source_hash: string
        }
        Returns: string
      }
      gmea_require_actor: { Args: { p_write?: boolean }; Returns: string }
      gmea_save_customer_income: { Args: { p_input: Json }; Returns: string }
      gmea_save_operation_expense: {
        Args: { p_value: Json; p_version: number }
        Returns: Json
      }
      gmea_update_rental_customer: {
        Args: {
          p_client: string
          p_id: string
          p_location: string
          p_version: number
        }
        Returns: string
      }
      has_role: {
        Args: { roles: Database["public"]["Enums"]["app_role"][] }
        Returns: boolean
      }
      import_gmea_customer_income: {
        Args: { p_actor: string; p_batch: Json }
        Returns: string
      }
      import_gmea_rental_history_record: {
        Args: { p_actor: string; p_record: Json }
        Returns: string
      }
      is_active_role: {
        Args: {
          p_role: Database["public"]["Enums"]["app_role"]
          p_user: string
        }
        Returns: boolean
      }
      last_ceo_approved_price: {
        Args: { p_request_id: string }
        Returns: number
      }
      lock_editable_estimate: {
        Args: { p_estimate_id: string }
        Returns: {
          created_at: string
          created_by: string
          id: string
          notes: string | null
          project_id: string
          return_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["estimate_status"]
          submitted_at: string | null
          superseded_at: string | null
          total: number
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "estimates"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      lock_order: {
        Args: { p_id: string; p_version: number }
        Returns: {
          approval_reasons: string[]
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          ceo_approved_at: string | null
          ceo_approved_by: string | null
          close_reason: string | null
          closed_short: boolean
          created_at: string
          id: string
          notes: string | null
          order_no: number
          po_issued_at: string | null
          project_id: string
          purchaser_id: string
          quantity: number
          quotation_ref: string
          request_id: string
          return_reason: string | null
          settled_at: string | null
          status: Database["public"]["Enums"]["purchase_order_status"]
          supplier_name: string
          total_price: number
          unit_price: number
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "purchase_orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      lock_request: {
        Args: { p_id: string; p_version: number }
        Returns: {
          above_estimate: boolean
          above_estimate_reason: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          close_reason: string | null
          closed_at: string | null
          closed_by: string | null
          created_at: string
          estimate_item_id: string | null
          estimated_unit_cost: number | null
          id: string
          item_name: string
          needed_by: string
          notes: string | null
          photo_count: number
          priority: Database["public"]["Enums"]["purchase_priority"]
          project_id: string
          purchaser_id: string
          quantity: number
          request_no: number
          requested_by: string | null
          requester_name: string | null
          requester_phone: string | null
          return_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          source: string
          status: Database["public"]["Enums"]["purchase_request_status"]
          unit: string
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "purchase_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      manila_today: { Args: never; Returns: string }
      mark_gmea_expense_viewed: {
        Args: { p_actor: string; p_expense: string; p_project: string }
        Returns: undefined
      }
      mark_gmea_rental_expense_viewed: {
        Args: { p_actor: string; p_expense: string }
        Returns: undefined
      }
      mark_notifications_read: { Args: { p_ids: string[] }; Returns: undefined }
      mutate_gmea_project: {
        Args: {
          p_actor: string
          p_command: Json
          p_project: string
          p_version: number
        }
        Returns: string
      }
      mutate_gmea_project_core: {
        Args: {
          p_actor: string
          p_command: Json
          p_project: string
          p_version: number
        }
        Returns: string
      }
      mutate_gmea_project_without_status: {
        Args: {
          p_actor: string
          p_command: Json
          p_project: string
          p_version: number
        }
        Returns: string
      }
      mutate_gmea_project_without_tax: {
        Args: {
          p_actor: string
          p_command: Json
          p_project: string
          p_version: number
        }
        Returns: string
      }
      mutate_gmea_rental: {
        Args: {
          p_actor: string
          p_command: Json
          p_rental: string
          p_version: number
        }
        Returns: string
      }
      mutate_gmea_rental_assignment: {
        Args: {
          p_actor: string
          p_command: Json
          p_rental: string
          p_version: number
        }
        Returns: string
      }
      mutate_gmea_rental_collection: {
        Args: {
          p_actor: string
          p_command: Json
          p_rental: string
          p_version: number
        }
        Returns: string
      }
      mutate_gmea_rental_equipment: {
        Args: {
          p_actor: string
          p_command: Json
          p_equipment: string
          p_version: number
        }
        Returns: string
      }
      mutate_gmea_rental_expense: {
        Args: {
          p_actor: string
          p_command: Json
          p_expense: string
          p_version: number
        }
        Returns: string
      }
      mutate_gmea_rental_worker: {
        Args: {
          p_actor: string
          p_command: Json
          p_version: number
          p_worker: string
        }
        Returns: string
      }
      notify_ceos: {
        Args: {
          p_body: string
          p_href: string
          p_kind: string
          p_project: string
          p_request: string
          p_title: string
          p_tone: string
        }
        Returns: undefined
      }
      notify_requester: {
        Args: {
          p_body: string
          p_kind: string
          p_request: Database["public"]["Tables"]["purchase_requests"]["Row"]
          p_title: string
          p_tone: string
        }
        Returns: undefined
      }
      notify_site: {
        Args: {
          p_body: string
          p_kind: string
          p_push: boolean
          p_request: Database["public"]["Tables"]["purchase_requests"]["Row"]
          p_title: string
          p_tone: string
        }
        Returns: undefined
      }
      notify_user: {
        Args: {
          p_body: string
          p_href: string
          p_kind: string
          p_project: string
          p_request: string
          p_title: string
          p_tone: string
          p_user: string
        }
        Returns: undefined
      }
      order_approval_reasons: {
        Args: {
          p_exclude_order: string
          p_quantity: number
          p_request: Database["public"]["Tables"]["purchase_requests"]["Row"]
          p_unit_price: number
        }
        Returns: string[]
      }
      order_delivered_quantity: {
        Args: { p_order_id: string }
        Returns: number
      }
      planned_quantity_used: {
        Args: { p_estimate_item_id: string; p_exclude_request: string }
        Returns: number
      }
      public_material_suggestions: {
        Args: never
        Returns: {
          name: string
          unit: string
        }[]
      }
      public_request_projects: {
        Args: never
        Returns: {
          id: string
          name: string
        }[]
      }
      public_site_snapshot: { Args: { p_project_id: string }; Returns: Json }
      project_work_done: {
        Args: { p_project_ids: string[] }
        Returns: {
          overall_percent: number
          progress_date: string
          project_id: string
        }[]
      }
      qty_text: {
        Args: { p_quantity: number; p_unit: string }
        Returns: string
      }
      raise_version_conflict: { Args: never; Returns: undefined }
      record_delivery: {
        Args: {
          p_condition: Database["public"]["Enums"]["delivery_condition"]
          p_delivery_date: string
          p_notes: string
          p_order_id: string
          p_order_version: number
          p_quantity: number
        }
        Returns: string
      }
      record_estimate_file: {
        Args: {
          p_detected_total: number
          p_estimate_id: string
          p_file_name: string
          p_file_size: number
          p_kind: Database["public"]["Enums"]["estimate_file_kind"]
          p_mime_type: string
          p_storage_path: string
          p_total_label: string
        }
        Returns: string
      }
      record_order_payment: {
        Args: {
          p_amount: number
          p_id: string
          p_method: Database["public"]["Enums"]["payment_method"]
          p_notes: string
          p_or_number: string
          p_paid_on: string
          p_receipt_file_name: string
          p_receipt_mime_type: string
          p_receipt_path: string
          p_version: number
        }
        Returns: string
      }
      review_expense: {
        Args: { p_decision: string; p_id: string; p_reason: string; p_version: number }
        Returns: undefined
      }
      save_expense: {
        Args: {
          p_allocations: Json
          p_amount: number
          p_category: Database["public"]["Enums"]["expense_category"]
          p_description: string
          p_expense_date: string
          p_id: string
          p_notes: string
          p_payee: string
          p_period_end: string
          p_period_start: string
          p_project_id: string
          p_proof_file_name: string
          p_proof_mime_type: string
          p_proof_path: string
          p_reference_no: string
          p_version: number
          p_worker_count: number
        }
        Returns: string
      }
      upload_order_po: {
        Args: {
          p_balance_due_date: string
          p_credit_days: number
          p_downpayment: number
          p_file_name: string
          p_file_path: string
          p_id: string
          p_mime_type: string
          p_payment_terms: Database["public"]["Enums"]["po_payment_terms"]
          p_po_date: string
          p_po_number: string
          p_replace_reason: string
          p_version: number
        }
        Returns: string
      }
      void_expense: {
        Args: { p_id: string; p_reason: string; p_version: number }
        Returns: undefined
      }
      void_order_payment: {
        Args: { p_payment_id: string; p_reason: string; p_version: number }
        Returns: undefined
      }
      record_project_document: {
        Args: {
          p_category: Database["public"]["Enums"]["document_category"]
          p_file_name: string
          p_file_size: number
          p_mime_type: string
          p_project_id: string
          p_storage_path: string
        }
        Returns: string
      }
      refresh_request_completion: {
        Args: { p_request_id: string }
        Returns: undefined
      }
      remove_estimate_file: { Args: { p_id: string }; Returns: undefined }
      remove_project_document: {
        Args: { p_id: string; p_reason: string }
        Returns: undefined
      }
      request_ordered_quantity: {
        Args: { p_exclude_order: string; p_request_id: string }
        Returns: number
      }
      require_project_status: {
        Args: {
          p_project_id: string
          p_statuses: Database["public"]["Enums"]["project_status"][]
        }
        Returns: {
          activated_at: string | null
          approved_estimate_id: string | null
          budget_ceiling: number
          client_name: string | null
          completed_at: string | null
          created_at: string
          created_by: string
          description: string | null
          end_date: string
          estimate_engineer_id: string
          id: string
          location: string
          name: string
          site_engineer_id: string | null
          start_date: string
          status: Database["public"]["Enums"]["project_status"]
          updated_at: string
          vat_mode: Database["public"]["Enums"]["vat_mode"]
          vat_rate: number
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "projects"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      require_role: {
        Args: { roles: Database["public"]["Enums"]["app_role"][] }
        Returns: string
      }
      require_site_engineer: {
        Args: { p_project_id: string }
        Returns: {
          activated_at: string | null
          approved_estimate_id: string | null
          budget_ceiling: number
          client_name: string | null
          completed_at: string | null
          created_at: string
          created_by: string
          description: string | null
          end_date: string
          estimate_engineer_id: string
          id: string
          location: string
          name: string
          site_engineer_id: string | null
          start_date: string
          status: Database["public"]["Enums"]["project_status"]
          updated_at: string
          vat_mode: Database["public"]["Enums"]["vat_mode"]
          vat_rate: number
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "projects"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      resubmit_purchase_request: {
        Args: {
          p_above_reason: string
          p_id: string
          p_item_name: string
          p_needed_by: string
          p_notes: string
          p_priority: Database["public"]["Enums"]["purchase_priority"]
          p_purchaser_id: string
          p_quantity: number
          p_unit: string
          p_version: number
        }
        Returns: undefined
      }
      resubmit_site_purchase_request: {
        Args: {
          p_above_reason: string
          p_id: string
          p_name: string
          p_needed_by: string
          p_notes: string
          p_phone: string
          p_priority: Database["public"]["Enums"]["purchase_priority"]
          p_quantity: number
          p_version: number
        }
        Returns: undefined
      }
      review_estimate: {
        Args: {
          p_decision: string
          p_id: string
          p_reason: string
          p_version: number
        }
        Returns: undefined
      }
      review_purchase_order: {
        Args: {
          p_decision: string
          p_id: string
          p_reason: string
          p_version: number
        }
        Returns: undefined
      }
      review_purchase_request: {
        Args: {
          p_decision: string
          p_id: string
          p_reason: string
          p_version: number
        }
        Returns: undefined
      }
      revise_purchase_order: {
        Args: {
          p_id: string
          p_notes: string
          p_quantity: number
          p_quotation_ref: string
          p_supplier_name: string
          p_unit_price: number
          p_version: number
        }
        Returns: undefined
      }
      set_my_job_title: {
        Args: { p_title: string }
        Returns: undefined
      }
      save_material_note: {
        Args: { p_body: string; p_catalog_item_id: string; p_version: number | null }
        Returns: number
      }
      project_erase_summary: {
        Args: { p_id: string }
        Returns: Json
      }
      erase_project: {
        Args: { p_confirm_name: string; p_id: string }
        Returns: Json
      }
      save_catalog_item: {
        Args: {
          p_category: Database["public"]["Enums"]["cost_category"]
          p_id: string
          p_is_active: boolean
          p_name: string
          p_owner_supplied: boolean
          p_unit: string
          p_unit_cost: number
          p_version: number
          p_work_type: string
        }
        Returns: string
      }
      save_estimate: {
        Args: {
          p_quote: Json
          p_boq: Json
          p_estimate_id: string
          p_notes: string
          p_project_id: string
          p_version: number
        }
        Returns: string
      }
      save_gmea_customer_income: {
        Args: { p_actor: string; p_input: Json }
        Returns: string
      }
      save_push_subscription: {
        Args: {
          p_auth: string
          p_endpoint: string
          p_p256dh: string
          p_phone: string
        }
        Returns: undefined
      }
      set_project_status: {
        Args: {
          p_id: string
          p_status: Database["public"]["Enums"]["project_status"]
          p_version: number
        }
        Returns: undefined
      }
      submit_estimate: {
        Args: { p_id: string; p_version: number }
        Returns: undefined
      }
      submit_site_purchase_request: {
        Args: {
          p_above_reason: string
          p_estimate_item_id: string
          p_item_name: string
          p_name: string
          p_needed_by: string
          p_notes: string
          p_phone: string
          p_photos: Json
          p_priority: Database["public"]["Enums"]["purchase_priority"]
          p_project_id: string
          p_quantity: number
          p_unit: string
        }
        Returns: number
      }
      update_progress_update: {
        Args: {
          p_id: string
          p_overall_percent: number
          p_progress_date: string
          p_remarks: string
          p_summary: string
          p_version: number
        }
        Returns: undefined
      }
      update_project: {
        Args: {
          p_client_name: string
          p_description: string
          p_end_date: string | null
          p_estimate_engineer_id: string | null
          p_id: string
          p_location: string
          p_name: string
          p_start_date: string | null
          p_version: number
        }
        Returns: number
      }
      validate_progress: {
        Args: { p_date: string; p_percent: number; p_summary: string }
        Returns: undefined
      }
      void_progress_update: {
        Args: { p_id: string; p_reason: string; p_version: number }
        Returns: undefined
      }
      withdraw_estimate: {
        Args: { p_id: string; p_version: number }
        Returns: undefined
      }
      withdraw_purchase_request: {
        Args: { p_id: string; p_version: number }
        Returns: undefined
      }
      write_audit: {
        Args: {
          p_action: string
          p_entity_id: string
          p_entity_type: string
          p_payload?: Json
          p_project_id: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role:
        | "admin"
        | "ceo"
        | "payroll_manager"
        | "engineer"
        | "purchaser"
        | "gmea"
        | "employee"
        | "accounting"
        | "estimator"
        | "site_engineer"
      cost_category:
        | "materials"
        | "labor"
        | "equipment"
        | "permits"
        | "services"
        | "utilities"
        | "transportation"
        | "miscellaneous"
        | "subcontract"
      delivery_condition: "good" | "partly_damaged" | "damaged"
      document_category:
        | "plans"
        | "reports"
        | "permits"
        | "contracts"
        | "photos"
        | "forms"
        | "other"
      estimate_file_kind: "workbook" | "subcontract_quote" | "other"
      estimate_status:
        | "draft"
        | "submitted"
        | "approved"
        | "returned"
        | "superseded"
        | "voided"
      expense_category:
        | "labor"
        | "subcontractor"
        | "equipment"
        | "permits_misc"
        | "office_rent"
        | "admin_salaries"
        | "utilities"
        | "office_supplies"
        | "other_overhead"
      expense_status: "submitted" | "returned" | "approved" | "voided"
      payment_method: "check" | "bank_transfer" | "cash"
      po_payment_terms:
        | "pay_before_delivery"
        | "cash_on_delivery"
        | "downpayment_credit"
        | "credit"
      project_status:
        | "planning"
        | "active"
        | "on_hold"
        | "completed"
        | "archived"
      purchase_order_status:
        | "price_pending"
        | "price_returned"
        | "approved"
        | "issued"
        | "settled"
        | "cancelled"
      purchase_priority: "low" | "medium" | "high" | "urgent"
      purchase_request_status:
        | "submitted"
        | "returned"
        | "approved"
        | "completed"
        | "closed"
        | "cancelled"
      vat_mode: "none" | "exclusive" | "inclusive"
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
      app_role: [
        "admin",
        "ceo",
        "payroll_manager",
        "engineer",
        "purchaser",
        "gmea",
        "employee",
        "accounting",
        "estimator",
        "site_engineer",
      ],
      cost_category: [
        "materials",
        "labor",
        "equipment",
        "permits",
        "services",
        "utilities",
        "transportation",
        "miscellaneous",
        "subcontract",
      ],
      delivery_condition: ["good", "partly_damaged", "damaged"],
      document_category: [
        "plans",
        "reports",
        "permits",
        "contracts",
        "photos",
        "forms",
        "other",
      ],
      estimate_file_kind: ["workbook", "subcontract_quote", "other"],
      estimate_status: [
        "draft",
        "submitted",
        "approved",
        "returned",
        "superseded",
        "voided",
      ],
      expense_category: [
        "labor",
        "subcontractor",
        "equipment",
        "permits_misc",
        "office_rent",
        "admin_salaries",
        "utilities",
        "office_supplies",
        "other_overhead",
      ],
      expense_status: ["submitted", "returned", "approved", "voided"],
      payment_method: ["check", "bank_transfer", "cash"],
      po_payment_terms: [
        "pay_before_delivery",
        "cash_on_delivery",
        "downpayment_credit",
        "credit",
      ],
      project_status: [
        "planning",
        "active",
        "on_hold",
        "completed",
        "archived",
      ],
      purchase_order_status: [
        "price_pending",
        "price_returned",
        "approved",
        "issued",
        "settled",
        "cancelled",
      ],
      purchase_priority: ["low", "medium", "high", "urgent"],
      purchase_request_status: [
        "submitted",
        "returned",
        "approved",
        "completed",
        "closed",
        "cancelled",
      ],
      vat_mode: ["none", "exclusive", "inclusive"],
    },
  },
} as const
