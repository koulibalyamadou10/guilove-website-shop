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
      gift_admin_audit_logs: {
        Row: {
          action: string
          admin_id: string | null
          created_at: string
          details: Json | null
          entity: string
          entity_id: string | null
          id: string
          new_value: Json | null
          old_value: Json | null
          reason: string | null
        }
        Insert: {
          action: string
          admin_id?: string | null
          created_at?: string
          details?: Json | null
          entity: string
          entity_id?: string | null
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          reason?: string | null
        }
        Update: {
          action?: string
          admin_id?: string | null
          created_at?: string
          details?: Json | null
          entity?: string
          entity_id?: string | null
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          reason?: string | null
        }
        Relationships: []
      }
      gift_admin_permissions: {
        Row: {
          created_at: string
          permission: string
          user_id: string
        }
        Insert: {
          created_at?: string
          permission: string
          user_id: string
        }
        Update: {
          created_at?: string
          permission?: string
          user_id?: string
        }
        Relationships: []
      }
      gift_bootstrap_admins: {
        Row: {
          email: string
        }
        Insert: {
          email: string
        }
        Update: {
          email?: string
        }
        Relationships: []
      }
      gift_categories: {
        Row: {
          created_at: string
          emoji: string | null
          id: string
          is_active: boolean
          name: string
          slug: string
          sort_order: number
        }
        Insert: {
          created_at?: string
          emoji?: string | null
          id?: string
          is_active?: boolean
          name: string
          slug: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          emoji?: string | null
          id?: string
          is_active?: boolean
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      gift_deliveries: {
        Row: {
          attempts: number
          companion_name: string | null
          contact_log: Json
          courier_name: string | null
          created_at: string
          date_confirmed: boolean
          delivered_at: string | null
          failure_reason: string | null
          id: string
          internal_notes: string | null
          order_id: string
          original_date: string
          original_slot: Database["public"]["Enums"]["gift_delivery_slot"]
          postpone_reason: string | null
          recipient_agreed: boolean | null
          scheduled_date: string
          scheduled_slot: Database["public"]["Enums"]["gift_delivery_slot"]
          updated_at: string
        }
        Insert: {
          attempts?: number
          companion_name?: string | null
          contact_log?: Json
          courier_name?: string | null
          created_at?: string
          date_confirmed?: boolean
          delivered_at?: string | null
          failure_reason?: string | null
          id?: string
          internal_notes?: string | null
          order_id: string
          original_date: string
          original_slot: Database["public"]["Enums"]["gift_delivery_slot"]
          postpone_reason?: string | null
          recipient_agreed?: boolean | null
          scheduled_date: string
          scheduled_slot: Database["public"]["Enums"]["gift_delivery_slot"]
          updated_at?: string
        }
        Update: {
          attempts?: number
          companion_name?: string | null
          contact_log?: Json
          courier_name?: string | null
          created_at?: string
          date_confirmed?: boolean
          delivered_at?: string | null
          failure_reason?: string | null
          id?: string
          internal_notes?: string | null
          order_id?: string
          original_date?: string
          original_slot?: Database["public"]["Enums"]["gift_delivery_slot"]
          postpone_reason?: string | null
          recipient_agreed?: boolean | null
          scheduled_date?: string
          scheduled_slot?: Database["public"]["Enums"]["gift_delivery_slot"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gift_deliveries_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "gift_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      gift_delivery_private_info: {
        Row: {
          address: string | null
          availability: string | null
          district: string | null
          id: string
          landmark: string | null
          logistics_notes: string | null
          order_id: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          availability?: string | null
          district?: string | null
          id?: string
          landmark?: string | null
          logistics_notes?: string | null
          order_id: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          availability?: string | null
          district?: string | null
          id?: string
          landmark?: string | null
          logistics_notes?: string | null
          order_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gift_delivery_private_info_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "gift_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      gift_guilove_identities: {
        Row: {
          guilove_user_id: string
          id: string
          last_sso_at: string
          linked_at: string
          shop_user_id: string
        }
        Insert: {
          guilove_user_id: string
          id?: string
          last_sso_at?: string
          linked_at?: string
          shop_user_id: string
        }
        Update: {
          guilove_user_id?: string
          id?: string
          last_sso_at?: string
          linked_at?: string
          shop_user_id?: string
        }
        Relationships: []
      }
      gift_identity_links: {
        Row: {
          created_at: string
          external_user_id: string
          id: string
          last_login_at: string
          provider: string
          user_id: string
        }
        Insert: {
          created_at?: string
          external_user_id: string
          id?: string
          last_login_at?: string
          provider: string
          user_id: string
        }
        Update: {
          created_at?: string
          external_user_id?: string
          id?: string
          last_login_at?: string
          provider?: string
          user_id?: string
        }
        Relationships: []
      }
      gift_notifications: {
        Row: {
          body: string
          created_at: string
          id: string
          order_id: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          order_id?: string | null
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          order_id?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gift_notifications_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "gift_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      gift_official_messages: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          id: string
          order_id: string
        }
        Insert: {
          body: string
          created_at?: string
          created_by?: string | null
          id?: string
          order_id: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gift_official_messages_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "gift_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      gift_order_items: {
        Row: {
          id: string
          order_id: string
          product_id: string
          product_image: string | null
          product_name: string
          quantity: number
          unit_price_gnf: number
        }
        Insert: {
          id?: string
          order_id: string
          product_id: string
          product_image?: string | null
          product_name: string
          quantity: number
          unit_price_gnf: number
        }
        Update: {
          id?: string
          order_id?: string
          product_id?: string
          product_image?: string | null
          product_name?: string
          quantity?: number
          unit_price_gnf?: number
        }
        Relationships: [
          {
            foreignKeyName: "gift_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "gift_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gift_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "gift_products"
            referencedColumns: ["id"]
          },
        ]
      }
      gift_order_status_history: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          note: string | null
          order_id: string
          status: Database["public"]["Enums"]["gift_order_status"]
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          order_id: string
          status: Database["public"]["Enums"]["gift_order_status"]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          order_id?: string
          status?: Database["public"]["Enums"]["gift_order_status"]
        }
        Relationships: [
          {
            foreignKeyName: "gift_order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "gift_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      gift_orders: {
        Row: {
          card_enabled: boolean
          card_template: string | null
          card_text: string | null
          confirmation_email_attempts: number
          confirmation_email_claimed_at: string | null
          confirmation_email_last_error: string | null
          confirmation_email_sent_at: string | null
          confirmation_email_status: string
          created_at: string
          delivery_date: string
          delivery_fee_gnf: number
          delivery_mode: Database["public"]["Enums"]["gift_delivery_mode"]
          delivery_slot: Database["public"]["Enums"]["gift_delivery_slot"]
          id: string
          identity_mode: Database["public"]["Enums"]["gift_identity_mode"]
          items_total_gnf: number
          message: string | null
          paid_at: string | null
          reference: string
          reservation_expires_at: string | null
          sender_whatsapp: string
          status: Database["public"]["Enums"]["gift_order_status"]
          total_gnf: number
          updated_at: string
          user_id: string
          video_status: Database["public"]["Enums"]["gift_video_status"]
        }
        Insert: {
          card_enabled?: boolean
          card_template?: string | null
          card_text?: string | null
          confirmation_email_attempts?: number
          confirmation_email_claimed_at?: string | null
          confirmation_email_last_error?: string | null
          confirmation_email_sent_at?: string | null
          confirmation_email_status?: string
          created_at?: string
          delivery_date: string
          delivery_fee_gnf: number
          delivery_mode: Database["public"]["Enums"]["gift_delivery_mode"]
          delivery_slot: Database["public"]["Enums"]["gift_delivery_slot"]
          id?: string
          identity_mode: Database["public"]["Enums"]["gift_identity_mode"]
          items_total_gnf: number
          message?: string | null
          paid_at?: string | null
          reference: string
          reservation_expires_at?: string | null
          sender_whatsapp: string
          status?: Database["public"]["Enums"]["gift_order_status"]
          total_gnf: number
          updated_at?: string
          user_id: string
          video_status?: Database["public"]["Enums"]["gift_video_status"]
        }
        Update: {
          card_enabled?: boolean
          card_template?: string | null
          card_text?: string | null
          confirmation_email_attempts?: number
          confirmation_email_claimed_at?: string | null
          confirmation_email_last_error?: string | null
          confirmation_email_sent_at?: string | null
          confirmation_email_status?: string
          created_at?: string
          delivery_date?: string
          delivery_fee_gnf?: number
          delivery_mode?: Database["public"]["Enums"]["gift_delivery_mode"]
          delivery_slot?: Database["public"]["Enums"]["gift_delivery_slot"]
          id?: string
          identity_mode?: Database["public"]["Enums"]["gift_identity_mode"]
          items_total_gnf?: number
          message?: string | null
          paid_at?: string | null
          reference?: string
          reservation_expires_at?: string | null
          sender_whatsapp?: string
          status?: Database["public"]["Enums"]["gift_order_status"]
          total_gnf?: number
          updated_at?: string
          user_id?: string
          video_status?: Database["public"]["Enums"]["gift_video_status"]
        }
        Relationships: []
      }
      gift_payment_events: {
        Row: {
          created_at: string
          event_id: string
          event_type: string | null
          handled: string
          id: string
          merchant_reference: string | null
          payload: Json | null
          transaction_id: string | null
        }
        Insert: {
          created_at?: string
          event_id: string
          event_type?: string | null
          handled: string
          id?: string
          merchant_reference?: string | null
          payload?: Json | null
          transaction_id?: string | null
        }
        Update: {
          created_at?: string
          event_id?: string
          event_type?: string | null
          handled?: string
          id?: string
          merchant_reference?: string | null
          payload?: Json | null
          transaction_id?: string | null
        }
        Relationships: []
      }
      gift_payments: {
        Row: {
          amount_gnf: number
          created_at: string
          currency: string
          djomy_transaction_id: string | null
          history: Json
          id: string
          is_simulated: boolean
          order_id: string
          payer_phone: string
          provider: string
          reference: string
          status: Database["public"]["Enums"]["gift_payment_status"]
          updated_at: string
        }
        Insert: {
          amount_gnf: number
          created_at?: string
          currency?: string
          djomy_transaction_id?: string | null
          history?: Json
          id?: string
          is_simulated?: boolean
          order_id: string
          payer_phone: string
          provider?: string
          reference: string
          status?: Database["public"]["Enums"]["gift_payment_status"]
          updated_at?: string
        }
        Update: {
          amount_gnf?: number
          created_at?: string
          currency?: string
          djomy_transaction_id?: string | null
          history?: Json
          id?: string
          is_simulated?: boolean
          order_id?: string
          payer_phone?: string
          provider?: string
          reference?: string
          status?: Database["public"]["Enums"]["gift_payment_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gift_payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "gift_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      gift_pin_attempts: {
        Row: {
          created_at: string
          email: string
          id: string
          ip: string | null
          reason: string | null
          success: boolean
          user_id: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          ip?: string | null
          reason?: string | null
          success: boolean
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          ip?: string | null
          reason?: string | null
          success?: boolean
          user_id?: string | null
        }
        Relationships: []
      }
      gift_products: {
        Row: {
          category_id: string
          created_at: string
          description: string
          id: string
          images: string[]
          is_demo: boolean
          is_featured: boolean
          low_stock_threshold: number
          main_image_index: number
          name: string
          price_gnf: number
          slug: string
          status: Database["public"]["Enums"]["gift_product_status"]
          stock_physical: number
          stock_reserved: number
          thumbnails: string[]
          updated_at: string
        }
        Insert: {
          category_id: string
          created_at?: string
          description?: string
          id?: string
          images?: string[]
          is_demo?: boolean
          is_featured?: boolean
          low_stock_threshold?: number
          main_image_index?: number
          name: string
          price_gnf: number
          slug: string
          status?: Database["public"]["Enums"]["gift_product_status"]
          stock_physical?: number
          stock_reserved?: number
          thumbnails?: string[]
          updated_at?: string
        }
        Update: {
          category_id?: string
          created_at?: string
          description?: string
          id?: string
          images?: string[]
          is_demo?: boolean
          is_featured?: boolean
          low_stock_threshold?: number
          main_image_index?: number
          name?: string
          price_gnf?: number
          slug?: string
          status?: Database["public"]["Enums"]["gift_product_status"]
          stock_physical?: number
          stock_reserved?: number
          thumbnails?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gift_products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "gift_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      gift_recipients: {
        Row: {
          created_at: string
          id: string
          name: string
          order_id: string
          phone: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          order_id: string
          phone: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          order_id?: string
          phone?: string
        }
        Relationships: [
          {
            foreignKeyName: "gift_recipients_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "gift_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      gift_refunds: {
        Row: {
          amount_gnf: number
          created_at: string
          destination_phone: string
          due_at: string
          handled_by: string | null
          id: string
          note: string | null
          order_id: string
          payment_id: string | null
          processed_at: string | null
          proof_url: string | null
          reason: string | null
          refused_at: string | null
          status: string
          transaction_reference: string | null
        }
        Insert: {
          amount_gnf: number
          created_at?: string
          destination_phone: string
          due_at?: string
          handled_by?: string | null
          id?: string
          note?: string | null
          order_id: string
          payment_id?: string | null
          processed_at?: string | null
          proof_url?: string | null
          reason?: string | null
          refused_at?: string | null
          status?: string
          transaction_reference?: string | null
        }
        Update: {
          amount_gnf?: number
          created_at?: string
          destination_phone?: string
          due_at?: string
          handled_by?: string | null
          id?: string
          note?: string | null
          order_id?: string
          payment_id?: string | null
          processed_at?: string | null
          proof_url?: string | null
          reason?: string | null
          refused_at?: string | null
          status?: string
          transaction_reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gift_refunds_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "gift_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gift_refunds_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "gift_payments"
            referencedColumns: ["id"]
          },
        ]
      }
      gift_settings: {
        Row: {
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          value: Json
        }
        Update: {
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      gift_sso_codes: {
        Row: {
          audience: string
          code_hash: string
          created_at: string
          email: string
          expires_at: string
          external_user_id: string
          full_name: string | null
          id: string
          issuer: string
          request_nonce: string
          used_at: string | null
        }
        Insert: {
          audience: string
          code_hash: string
          created_at?: string
          email: string
          expires_at: string
          external_user_id: string
          full_name?: string | null
          id?: string
          issuer: string
          request_nonce: string
          used_at?: string | null
        }
        Update: {
          audience?: string
          code_hash?: string
          created_at?: string
          email?: string
          expires_at?: string
          external_user_id?: string
          full_name?: string | null
          id?: string
          issuer?: string
          request_nonce?: string
          used_at?: string | null
        }
        Relationships: []
      }
      gift_sso_pending: {
        Row: {
          created_at: string
          expires_at: string
          first_name: string | null
          guilove_user_id: string
          id: string
          last_name: string | null
          token_hash: string
          used_at: string | null
        }
        Insert: {
          created_at?: string
          expires_at: string
          first_name?: string | null
          guilove_user_id: string
          id?: string
          last_name?: string | null
          token_hash: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          expires_at?: string
          first_name?: string | null
          guilove_user_id?: string
          id?: string
          last_name?: string | null
          token_hash?: string
          used_at?: string | null
        }
        Relationships: []
      }
      gift_stock_movements: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          kind: string
          note: string | null
          order_id: string | null
          product_id: string
          quantity: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          note?: string | null
          order_id?: string | null
          product_id: string
          quantity: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          note?: string | null
          order_id?: string | null
          product_id?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "gift_stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "gift_products"
            referencedColumns: ["id"]
          },
        ]
      }
      gift_support_requests: {
        Row: {
          assigned_to: string | null
          attachment_path: string | null
          created_at: string
          description: string
          email: string
          full_name: string
          id: string
          order_id: string
          reason: string
          reference: string
          status: string
          updated_at: string
          user_id: string
          whatsapp: string
        }
        Insert: {
          assigned_to?: string | null
          attachment_path?: string | null
          created_at?: string
          description: string
          email: string
          full_name: string
          id?: string
          order_id: string
          reason: string
          reference: string
          status?: string
          updated_at?: string
          user_id: string
          whatsapp: string
        }
        Update: {
          assigned_to?: string | null
          attachment_path?: string | null
          created_at?: string
          description?: string
          email?: string
          full_name?: string
          id?: string
          order_id?: string
          reason?: string
          reference?: string
          status?: string
          updated_at?: string
          user_id?: string
          whatsapp?: string
        }
        Relationships: [
          {
            foreignKeyName: "gift_support_requests_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "gift_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      gift_user_pins: {
        Row: {
          created_at: string
          failed_count: number
          locked_until: string | null
          pin_hash: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          failed_count?: number
          locked_until?: string | null
          pin_hash: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          failed_count?: number
          locked_until?: string | null
          pin_hash?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      music_generations: {
        Row: {
          attempt: number
          cost_usd: number
          created_at: string
          error: string | null
          fal_request_id: string | null
          finished_at: string | null
          id: string
          mode: string
          order_id: string
          status: string
        }
        Insert: {
          attempt: number
          cost_usd?: number
          created_at?: string
          error?: string | null
          fal_request_id?: string | null
          finished_at?: string | null
          id?: string
          mode: string
          order_id: string
          status?: string
        }
        Update: {
          attempt?: number
          cost_usd?: number
          created_at?: string
          error?: string | null
          fal_request_id?: string | null
          finished_at?: string | null
          id?: string
          mode?: string
          order_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "music_generations_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "music_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      music_orders: {
        Row: {
          access_expires_at: string | null
          access_revoked_at: string | null
          access_token_hash: string | null
          audio_path: string | null
          created_at: string
          customer_email: string | null
          djomy_transaction_id: string | null
          email_attempts: number
          email_claimed_at: string | null
          email_error: string | null
          email_sent_at: string | null
          email_status: string
          email_token_hash: string | null
          fal_request_id: string | null
          generation_status: string
          id: string
          is_test: boolean
          language: string
          last_error: string | null
          lyrics: string
          occasion: string
          paid_at: string | null
          payer_phone: string | null
          payment_status: string
          price_gnf: number
          recipient_name: string
          reference: string
          style: string
          updated_at: string
          user_id: string | null
          voice: string
        }
        Insert: {
          access_expires_at?: string | null
          access_revoked_at?: string | null
          access_token_hash?: string | null
          audio_path?: string | null
          created_at?: string
          customer_email?: string | null
          djomy_transaction_id?: string | null
          email_attempts?: number
          email_claimed_at?: string | null
          email_error?: string | null
          email_sent_at?: string | null
          email_status?: string
          email_token_hash?: string | null
          fal_request_id?: string | null
          generation_status?: string
          id?: string
          is_test?: boolean
          language: string
          last_error?: string | null
          lyrics: string
          occasion: string
          paid_at?: string | null
          payer_phone?: string | null
          payment_status?: string
          price_gnf: number
          recipient_name: string
          reference: string
          style: string
          updated_at?: string
          user_id?: string | null
          voice: string
        }
        Update: {
          access_expires_at?: string | null
          access_revoked_at?: string | null
          access_token_hash?: string | null
          audio_path?: string | null
          created_at?: string
          customer_email?: string | null
          djomy_transaction_id?: string | null
          email_attempts?: number
          email_claimed_at?: string | null
          email_error?: string | null
          email_sent_at?: string | null
          email_status?: string
          email_token_hash?: string | null
          fal_request_id?: string | null
          generation_status?: string
          id?: string
          is_test?: boolean
          language?: string
          last_error?: string | null
          lyrics?: string
          occasion?: string
          paid_at?: string | null
          payer_phone?: string | null
          payment_status?: string
          price_gnf?: number
          recipient_name?: string
          reference?: string
          style?: string
          updated_at?: string
          user_id?: string | null
          voice?: string
        }
        Relationships: []
      }
      music_settings: {
        Row: {
          cost_per_generation_usd: number
          daily_budget_usd: number
          generation_enabled: boolean
          id: boolean
          live_generation_enabled: boolean
          live_payment_enabled: boolean
          model: string
          price_gnf: number
          updated_at: string
        }
        Insert: {
          cost_per_generation_usd?: number
          daily_budget_usd?: number
          generation_enabled?: boolean
          id?: boolean
          live_generation_enabled?: boolean
          live_payment_enabled?: boolean
          model?: string
          price_gnf?: number
          updated_at?: string
        }
        Update: {
          cost_per_generation_usd?: number
          daily_budget_usd?: number
          generation_enabled?: boolean
          id?: boolean
          live_generation_enabled?: boolean
          live_payment_enabled?: boolean
          model?: string
          price_gnf?: number
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          first_name: string | null
          full_name: string | null
          id: string
          last_name: string | null
          updated_at: string
          whatsapp: string | null
        }
        Insert: {
          created_at?: string
          first_name?: string | null
          full_name?: string | null
          id: string
          last_name?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          created_at?: string
          first_name?: string | null
          full_name?: string | null
          id?: string
          last_name?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      gift_admin_adjust_stock: {
        Args: { _kind: string; _product: string; _qty: number; _reason: string }
        Returns: Json
      }
      gift_admin_contact: {
        Args: { _order: string; _outcome: string; _reason?: string }
        Returns: Json
      }
      gift_admin_customer: { Args: { _order: string }; Returns: Json }
      gift_admin_delivery_failed: {
        Args: { _order: string; _reason: string }
        Returns: Json
      }
      gift_admin_list_staff: { Args: never; Returns: Json }
      gift_admin_refund: {
        Args: {
          _note?: string
          _proof_url?: string
          _refund: string
          _status: string
          _tx_ref?: string
        }
        Returns: Json
      }
      gift_admin_save_private_info: {
        Args: {
          _address: string
          _availability: string
          _district: string
          _landmark: string
          _notes: string
          _order: string
        }
        Returns: undefined
      }
      gift_admin_send_message: {
        Args: { _body: string; _order: string }
        Returns: string
      }
      gift_admin_set_setting: {
        Args: { _key: string; _value: Json }
        Returns: undefined
      }
      gift_admin_set_staff: {
        Args: { _email: string; _perms: string[] }
        Returns: Json
      }
      gift_admin_set_status: {
        Args: {
          _note?: string
          _order: string
          _status: Database["public"]["Enums"]["gift_order_status"]
        }
        Returns: Json
      }
      gift_admin_set_video: {
        Args: {
          _order: string
          _status: Database["public"]["Enums"]["gift_video_status"]
        }
        Returns: Json
      }
      gift_admin_stats: { Args: { _from: string; _to: string }; Returns: Json }
      gift_admin_update_delivery: {
        Args: {
          _companion: string
          _courier: string
          _date: string
          _date_confirmed: boolean
          _order: string
          _reason?: string
          _slot: Database["public"]["Enums"]["gift_delivery_slot"]
        }
        Returns: Json
      }
      gift_audit: {
        Args: {
          _action: string
          _entity: string
          _entity_id: string
          _new: Json
          _old: Json
          _reason: string
        }
        Returns: undefined
      }
      gift_can: { Args: { _perm: string }; Returns: boolean }
      gift_check_cart: { Args: { _items: Json }; Returns: Json }
      gift_check_password: {
        Args: { _password: string; _user: string }
        Returns: boolean
      }
      gift_create_order: {
        Args: {
          _card_enabled?: boolean
          _card_template?: string
          _card_text?: string
          _delivery_date: string
          _delivery_mode: Database["public"]["Enums"]["gift_delivery_mode"]
          _delivery_slot: Database["public"]["Enums"]["gift_delivery_slot"]
          _identity_mode: Database["public"]["Enums"]["gift_identity_mode"]
          _items: Json
          _message: string
          _payer_phone: string
          _recipient_name: string
          _recipient_phone: string
          _sender_whatsapp: string
        }
        Returns: Json
      }
      gift_create_support_request: {
        Args: {
          _attachment_path: string
          _description: string
          _email: string
          _full_name: string
          _order_reference: string
          _reason: string
          _whatsapp: string
        }
        Returns: Json
      }
      gift_fail_payment: {
        Args: {
          _note?: string
          _payment_reference: string
          _status: Database["public"]["Enums"]["gift_payment_status"]
        }
        Returns: Json
      }
      gift_is_staff: { Args: never; Returns: boolean }
      gift_mark_payment_pending: {
        Args: { _payment_reference: string }
        Returns: Json
      }
      gift_mark_payment_verifying: {
        Args: { _payment_reference: string }
        Returns: Json
      }
      gift_my_access: { Args: never; Returns: Json }
      gift_release_expired: { Args: never; Returns: number }
      gift_setting: { Args: { _key: string }; Returns: Json }
      gift_settle_payment: {
        Args: {
          _amount_gnf: number
          _currency: string
          _payment_reference: string
          _success: boolean
          _transaction_id: string
        }
        Returns: Json
      }
      gift_slot_enabled: {
        Args: { _slot: Database["public"]["Enums"]["gift_delivery_slot"] }
        Returns: boolean
      }
      gift_slot_start: {
        Args: {
          _date: string
          _slot: Database["public"]["Enums"]["gift_delivery_slot"]
        }
        Returns: string
      }
      gift_status_message: {
        Args: { _s: Database["public"]["Enums"]["gift_order_status"] }
        Returns: string
      }
      gift_status_title: {
        Args: { _s: Database["public"]["Enums"]["gift_order_status"] }
        Returns: string
      }
      gift_user_id_by_email: { Args: { _email: string }; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      music_claim_generation: { Args: { _order: string }; Returns: Json }
      music_create_order: {
        Args: {
          _language: string
          _lyrics: string
          _name: string
          _occasion: string
          _style: string
          _voice: string
        }
        Returns: Json
      }
      music_create_order_v2: {
        Args: {
          _email: string
          _language: string
          _lyrics: string
          _name: string
          _occasion: string
          _style: string
          _token_hash: string
          _user: string
          _voice: string
        }
        Returns: Json
      }
      music_finish_generation: {
        Args: {
          _audio_path: string
          _error: string
          _generation: string
          _success: boolean
        }
        Returns: undefined
      }
      music_record_request: {
        Args: { _generation: string; _request_id: string }
        Returns: undefined
      }
      music_settle_payment: {
        Args: { _amount_gnf: number; _reference: string; _success: boolean }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
      gift_delivery_mode: "simple" | "romantic"
      gift_delivery_slot: "morning" | "afternoon" | "evening"
      gift_identity_mode: "revealed" | "anonymous" | "revealed_after"
      gift_order_status:
        | "awaiting_payment"
        | "payment_failed"
        | "paid"
        | "received"
        | "contacting"
        | "awaiting_response"
        | "accepted"
        | "refused"
        | "refund_pending"
        | "refunded"
        | "preparing"
        | "out_for_delivery"
        | "unreachable"
        | "postponed"
        | "delivered"
        | "video_done"
        | "video_sent"
        | "cancelled"
      gift_payment_status:
        | "initiated"
        | "pending"
        | "verifying"
        | "success"
        | "failed"
        | "cancelled"
        | "timeout"
      gift_product_status: "draft" | "published" | "archived"
      gift_video_status:
        | "not_applicable"
        | "pending"
        | "refused"
        | "authorized"
        | "done"
        | "sent"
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
      app_role: ["admin", "moderator", "user"],
      gift_delivery_mode: ["simple", "romantic"],
      gift_delivery_slot: ["morning", "afternoon", "evening"],
      gift_identity_mode: ["revealed", "anonymous", "revealed_after"],
      gift_order_status: [
        "awaiting_payment",
        "payment_failed",
        "paid",
        "received",
        "contacting",
        "awaiting_response",
        "accepted",
        "refused",
        "refund_pending",
        "refunded",
        "preparing",
        "out_for_delivery",
        "unreachable",
        "postponed",
        "delivered",
        "video_done",
        "video_sent",
        "cancelled",
      ],
      gift_payment_status: [
        "initiated",
        "pending",
        "verifying",
        "success",
        "failed",
        "cancelled",
        "timeout",
      ],
      gift_product_status: ["draft", "published", "archived"],
      gift_video_status: [
        "not_applicable",
        "pending",
        "refused",
        "authorized",
        "done",
        "sent",
      ],
    },
  },
} as const
