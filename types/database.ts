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
      cost_catalog_items: {
        Row: {
          category: Database["public"]["Enums"]["cost_category"]
          created_at: string
          created_by: string
          id: string
          is_active: boolean
          name: string
          unit: string
          unit_cost: number
          updated_at: string
          version: number
        }
        Insert: {
          category: Database["public"]["Enums"]["cost_category"]
          created_at?: string
          created_by: string
          id?: string
          is_active?: boolean
          name: string
          unit: string
          unit_cost: number
          updated_at?: string
          version?: number
        }
        Update: {
          category?: Database["public"]["Enums"]["cost_category"]
          created_at?: string
          created_by?: string
          id?: string
          is_active?: boolean
          name?: string
          unit?: string
          unit_cost?: number
          updated_at?: string
          version?: number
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
        Insert: {
          created_at?: string
          created_by: string
          id?: string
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
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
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
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string
          id: string
          is_active: boolean
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          username: string
        }
        Insert: {
          created_at?: string
          full_name: string
          id: string
          is_active?: boolean
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          username: string
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          is_active?: boolean
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          username?: string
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
        Insert: {
          activated_at?: string | null
          approved_estimate_id?: string | null
          budget_ceiling: number
          client_name?: string | null
          completed_at?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          end_date: string
          estimate_engineer_id: string
          id?: string
          location: string
          name: string
          site_engineer_id?: string | null
          start_date: string
          status?: Database["public"]["Enums"]["project_status"]
          updated_at?: string
          vat_mode?: Database["public"]["Enums"]["vat_mode"]
          vat_rate?: number
          version?: number
        }
        Update: {
          activated_at?: string | null
          approved_estimate_id?: string | null
          budget_ceiling?: number
          client_name?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          end_date?: string
          estimate_engineer_id?: string
          id?: string
          location?: string
          name?: string
          site_engineer_id?: string | null
          start_date?: string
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
        Relationships: []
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
          paid_at: string | null
          payment_ref: string | null
          project_id: string
          purchaser_id: string
          quantity: number
          quotation_ref: string
          receipt_file_name: string | null
          receipt_mime_type: string | null
          receipt_path: string | null
          request_id: string
          return_reason: string | null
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
          paid_at?: string | null
          payment_ref?: string | null
          project_id: string
          purchaser_id: string
          quantity: number
          quotation_ref: string
          receipt_file_name?: string | null
          receipt_mime_type?: string | null
          receipt_path?: string | null
          request_id: string
          return_reason?: string | null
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
          paid_at?: string | null
          payment_ref?: string | null
          project_id?: string
          purchaser_id?: string
          quantity?: number
          quotation_ref?: string
          receipt_file_name?: string | null
          receipt_mime_type?: string | null
          receipt_path?: string | null
          request_id?: string
          return_reason?: string | null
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
        Relationships: []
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
          priority: Database["public"]["Enums"]["purchase_priority"]
          project_id: string
          purchaser_id: string
          quantity: number
          request_no: number
          requested_by: string | null
          return_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["purchase_request_status"]
          unit: string
          updated_at: string
          version: number
          source: string
          requester_name: string | null
          requester_phone: string | null
          photo_count: number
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
          priority?: Database["public"]["Enums"]["purchase_priority"]
          project_id: string
          purchaser_id: string
          quantity: number
          request_no?: number
          requested_by?: string | null
          return_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["purchase_request_status"]
          unit: string
          updated_at?: string
          version?: number
          source?: string
          requester_name?: string | null
          requester_phone?: string | null
          photo_count?: number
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
          priority?: Database["public"]["Enums"]["purchase_priority"]
          project_id?: string
          purchaser_id?: string
          quantity?: number
          request_no?: number
          requested_by?: string | null
          return_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["purchase_request_status"]
          unit?: string
          updated_at?: string
          version?: number
          source?: string
          requester_name?: string | null
          requester_phone?: string | null
          photo_count?: number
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
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      activate_project: {
        Args: { p_id: string; p_site_engineer_id: string; p_version: number }
        Returns: undefined
      }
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
      close_order_short: {
        Args: { p_id: string; p_reason: string; p_version: number }
        Returns: undefined
      }
      close_purchase_request: {
        Args: { p_id: string; p_reason: string; p_version: number }
        Returns: undefined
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
          p_budget_ceiling: number
          p_client_name: string
          p_description: string
          p_end_date: string
          p_estimate_engineer_id: string
          p_location: string
          p_name: string
          p_start_date: string
          p_vat_mode: Database["public"]["Enums"]["vat_mode"]
          p_vat_rate: number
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
      public_request_projects: {
        Args: never
        Returns: { id: string; name: string }[]
      }
      public_material_suggestions: {
        Args: never
        Returns: { name: string; unit: string }[]
      }
      public_site_snapshot: {
        Args: { p_project_id: string }
        Returns: Json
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
      cancel_site_purchase_request: {
        Args: { p_id: string; p_name: string; p_phone: string; p_reason: string; p_version: number }
        Returns: undefined
      }
      claim_pending_pushes: {
        Args: { p_limit?: number }
        Returns: Json
      }
      delete_push_subscription: {
        Args: { p_endpoint: string }
        Returns: undefined
      }
      mark_notifications_read: {
        Args: { p_ids: string[] | null }
        Returns: undefined
      }
      save_push_subscription: {
        Args: { p_auth: string; p_endpoint: string; p_p256dh: string; p_phone: string }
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
      discard_estimate: {
        Args: { p_id: string; p_version: number }
        Returns: undefined
      }
      has_role: {
        Args: { roles: Database["public"]["Enums"]["app_role"][] }
        Returns: boolean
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
          paid_at: string | null
          payment_ref: string | null
          project_id: string
          purchaser_id: string
          quantity: number
          quotation_ref: string
          receipt_file_name: string | null
          receipt_mime_type: string | null
          receipt_path: string | null
          request_id: string
          return_reason: string | null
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
          priority: Database["public"]["Enums"]["purchase_priority"]
          project_id: string
          purchaser_id: string
          quantity: number
          request_no: number
          requested_by: string
          return_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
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
          p_id: string
          p_payment_ref: string
          p_receipt_file_name: string
          p_receipt_mime_type: string
          p_receipt_path: string
          p_version: number
        }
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
      save_catalog_item: {
        Args: {
          p_category: Database["public"]["Enums"]["cost_category"]
          p_id: string
          p_is_active: boolean
          p_name: string
          p_unit: string
          p_unit_cost: number
          p_version: number
        }
        Returns: string
      }
      save_estimate: {
        Args: {
          p_boq: Json
          p_estimate_id: string
          p_notes: string
          p_project_id: string
          p_version: number
        }
        Returns: string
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
          p_budget_ceiling: number
          p_client_name: string
          p_description: string
          p_end_date: string
          p_estimate_engineer_id: string
          p_id: string
          p_location: string
          p_name: string
          p_start_date: string
          p_vat_mode: Database["public"]["Enums"]["vat_mode"]
          p_vat_rate: number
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
      project_status:
        | "planning"
        | "active"
        | "on_hold"
        | "completed"
        | "archived"
      purchase_order_status:
        | "price_pending"
        | "price_returned"
        | "ready_to_pay"
        | "paid"
        | "received"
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
        "ready_to_pay",
        "paid",
        "received",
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
