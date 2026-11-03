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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      agribot_conversations: {
        Row: {
          created_at: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      agribot_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          parts: Json
          role: string
          user_id: string
        }
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          parts?: Json
          role: string
          user_id: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          parts?: Json
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agribot_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "agribot_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      agribot_usage: {
        Row: {
          count: number
          day: string
          subject: string
        }
        Insert: {
          count?: number
          day?: string
          subject: string
        }
        Update: {
          count?: number
          day?: string
          subject?: string
        }
        Relationships: []
      }
      b2b_events: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          ends_at: string | null
          event_type: string
          id: string
          link: string | null
          location: string | null
          organizer: string | null
          region: string | null
          starts_at: string
          status: string
          title: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          event_type?: string
          id?: string
          link?: string | null
          location?: string | null
          organizer?: string | null
          region?: string | null
          starts_at: string
          status?: string
          title: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          event_type?: string
          id?: string
          link?: string | null
          location?: string | null
          organizer?: string | null
          region?: string | null
          starts_at?: string
          status?: string
          title?: string
        }
        Relationships: []
      }
      b2b_requests: {
        Row: {
          admin_note: string | null
          budget: string | null
          company: string
          contact_name: string
          created_at: string
          delivery_region: string | null
          duration: string | null
          email: string | null
          frequency: string | null
          id: string
          message: string | null
          phone: string
          products: string
          request_type: string
          sector: string | null
          start_date: string | null
          status: string
          user_id: string | null
          volume: string | null
        }
        Insert: {
          admin_note?: string | null
          budget?: string | null
          company: string
          contact_name: string
          created_at?: string
          delivery_region?: string | null
          duration?: string | null
          email?: string | null
          frequency?: string | null
          id?: string
          message?: string | null
          phone: string
          products: string
          request_type: string
          sector?: string | null
          start_date?: string | null
          status?: string
          user_id?: string | null
          volume?: string | null
        }
        Update: {
          admin_note?: string | null
          budget?: string | null
          company?: string
          contact_name?: string
          created_at?: string
          delivery_region?: string | null
          duration?: string | null
          email?: string | null
          frequency?: string | null
          id?: string
          message?: string | null
          phone?: string
          products?: string
          request_type?: string
          sector?: string | null
          start_date?: string | null
          status?: string
          user_id?: string | null
          volume?: string | null
        }
        Relationships: []
      }
      cart_items: {
        Row: {
          created_at: string
          id: string
          listing_id: string
          quantity: number
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          listing_id: string
          quantity?: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          listing_id?: string
          quantity?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cart_items_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      climate_alerts: {
        Row: {
          created_at: string
          created_by: string | null
          ends_at: string | null
          id: string
          message: string
          region: string
          severity: Database["public"]["Enums"]["alert_severity"]
          starts_at: string
          title: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          message: string
          region: string
          severity?: Database["public"]["Enums"]["alert_severity"]
          starts_at?: string
          title: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          message?: string
          region?: string
          severity?: Database["public"]["Enums"]["alert_severity"]
          starts_at?: string
          title?: string
        }
        Relationships: []
      }
      coop_contributions: {
        Row: {
          amount_fcfa: number
          cooperative_id: string
          created_at: string
          id: string
          member_id: string
          note: string | null
          wallet_tx_id: string | null
        }
        Insert: {
          amount_fcfa: number
          cooperative_id: string
          created_at?: string
          id?: string
          member_id: string
          note?: string | null
          wallet_tx_id?: string | null
        }
        Update: {
          amount_fcfa?: number
          cooperative_id?: string
          created_at?: string
          id?: string
          member_id?: string
          note?: string | null
          wallet_tx_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coop_contributions_cooperative_id_fkey"
            columns: ["cooperative_id"]
            isOneToOne: false
            referencedRelation: "cooperatives"
            referencedColumns: ["id"]
          },
        ]
      }
      coop_credentials: {
        Row: {
          cooperative_id: string
          created_at: string
          created_by: string | null
          id: string
          last_login_at: string | null
          login_id: string
          must_change_password: boolean
          password_hash: string
          updated_at: string
        }
        Insert: {
          cooperative_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          last_login_at?: string | null
          login_id: string
          must_change_password?: boolean
          password_hash: string
          updated_at?: string
        }
        Update: {
          cooperative_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          last_login_at?: string | null
          login_id?: string
          must_change_password?: boolean
          password_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "coop_credentials_cooperative_id_fkey"
            columns: ["cooperative_id"]
            isOneToOne: true
            referencedRelation: "cooperatives"
            referencedColumns: ["id"]
          },
        ]
      }
      coop_distribution_shares: {
        Row: {
          amount_fcfa: number
          created_at: string
          distribution_id: string
          id: string
          member_id: string
          wallet_tx_id: string | null
        }
        Insert: {
          amount_fcfa: number
          created_at?: string
          distribution_id: string
          id?: string
          member_id: string
          wallet_tx_id?: string | null
        }
        Update: {
          amount_fcfa?: number
          created_at?: string
          distribution_id?: string
          id?: string
          member_id?: string
          wallet_tx_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coop_distribution_shares_distribution_id_fkey"
            columns: ["distribution_id"]
            isOneToOne: false
            referencedRelation: "coop_distributions"
            referencedColumns: ["id"]
          },
        ]
      }
      coop_distributions: {
        Row: {
          completed_at: string | null
          cooperative_id: string
          created_at: string
          id: string
          initiated_by: string
          method: string
          note: string | null
          status: string
          total_amount_fcfa: number
        }
        Insert: {
          completed_at?: string | null
          cooperative_id: string
          created_at?: string
          id?: string
          initiated_by: string
          method?: string
          note?: string | null
          status?: string
          total_amount_fcfa: number
        }
        Update: {
          completed_at?: string | null
          cooperative_id?: string
          created_at?: string
          id?: string
          initiated_by?: string
          method?: string
          note?: string | null
          status?: string
          total_amount_fcfa?: number
        }
        Relationships: [
          {
            foreignKeyName: "coop_distributions_cooperative_id_fkey"
            columns: ["cooperative_id"]
            isOneToOne: false
            referencedRelation: "cooperatives"
            referencedColumns: ["id"]
          },
        ]
      }
      coop_sessions: {
        Row: {
          cooperative_id: string
          created_at: string
          expires_at: string
          id: string
          last_seen_at: string
          token: string
        }
        Insert: {
          cooperative_id: string
          created_at?: string
          expires_at: string
          id?: string
          last_seen_at?: string
          token: string
        }
        Update: {
          cooperative_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          last_seen_at?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "coop_sessions_cooperative_id_fkey"
            columns: ["cooperative_id"]
            isOneToOne: false
            referencedRelation: "cooperatives"
            referencedColumns: ["id"]
          },
        ]
      }
      coop_tontine_members: {
        Row: {
          created_at: string
          id: string
          paid_amount_fcfa: number | null
          paid_at: string | null
          tontine_id: string
          turn_order: number
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          paid_amount_fcfa?: number | null
          paid_at?: string | null
          tontine_id: string
          turn_order: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          paid_amount_fcfa?: number | null
          paid_at?: string | null
          tontine_id?: string
          turn_order?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coop_tontine_members_tontine_id_fkey"
            columns: ["tontine_id"]
            isOneToOne: false
            referencedRelation: "coop_tontines"
            referencedColumns: ["id"]
          },
        ]
      }
      coop_tontines: {
        Row: {
          cooperative_id: string
          created_at: string
          created_by: string | null
          current_turn: number
          cycle_amount_fcfa: number
          frequency: string
          id: string
          name: string
          status: string
          updated_at: string
        }
        Insert: {
          cooperative_id: string
          created_at?: string
          created_by?: string | null
          current_turn?: number
          cycle_amount_fcfa: number
          frequency?: string
          id?: string
          name: string
          status?: string
          updated_at?: string
        }
        Update: {
          cooperative_id?: string
          created_at?: string
          created_by?: string | null
          current_turn?: number
          cycle_amount_fcfa?: number
          frequency?: string
          id?: string
          name?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "coop_tontines_cooperative_id_fkey"
            columns: ["cooperative_id"]
            isOneToOne: false
            referencedRelation: "cooperatives"
            referencedColumns: ["id"]
          },
        ]
      }
      cooperative_applications: {
        Row: {
          admin_note: string | null
          applicant_id: string | null
          bank_info: string | null
          commune: string | null
          cooperative_id: string | null
          country: string | null
          created_at: string
          department: string | null
          description: string | null
          entity_type: string
          filieres: string[]
          id: string
          id_doc_url: string | null
          id_number: string | null
          legal_name: string
          member_count: number | null
          members_roster: Json
          region: string | null
          registration_doc_url: string | null
          registration_number: string | null
          representative_email: string
          representative_name: string
          representative_phone: string
          representative_role: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
        }
        Insert: {
          admin_note?: string | null
          applicant_id?: string | null
          bank_info?: string | null
          commune?: string | null
          cooperative_id?: string | null
          country?: string | null
          created_at?: string
          department?: string | null
          description?: string | null
          entity_type?: string
          filieres?: string[]
          id?: string
          id_doc_url?: string | null
          id_number?: string | null
          legal_name: string
          member_count?: number | null
          members_roster?: Json
          region?: string | null
          registration_doc_url?: string | null
          registration_number?: string | null
          representative_email: string
          representative_name: string
          representative_phone: string
          representative_role?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          admin_note?: string | null
          applicant_id?: string | null
          bank_info?: string | null
          commune?: string | null
          cooperative_id?: string | null
          country?: string | null
          created_at?: string
          department?: string | null
          description?: string | null
          entity_type?: string
          filieres?: string[]
          id?: string
          id_doc_url?: string | null
          id_number?: string | null
          legal_name?: string
          member_count?: number | null
          members_roster?: Json
          region?: string | null
          registration_doc_url?: string | null
          registration_number?: string | null
          representative_email?: string
          representative_name?: string
          representative_phone?: string
          representative_role?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cooperative_applications_cooperative_id_fkey"
            columns: ["cooperative_id"]
            isOneToOne: false
            referencedRelation: "cooperatives"
            referencedColumns: ["id"]
          },
        ]
      }
      cooperative_join_requests: {
        Row: {
          cooperative_id: string
          created_at: string
          id: string
          message: string | null
          status: Database["public"]["Enums"]["join_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          cooperative_id: string
          created_at?: string
          id?: string
          message?: string | null
          status?: Database["public"]["Enums"]["join_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          cooperative_id?: string
          created_at?: string
          id?: string
          message?: string | null
          status?: Database["public"]["Enums"]["join_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cooperative_join_requests_cooperative_id_fkey"
            columns: ["cooperative_id"]
            isOneToOne: false
            referencedRelation: "cooperatives"
            referencedColumns: ["id"]
          },
        ]
      }
      cooperative_members: {
        Row: {
          cooperative_id: string
          id: string
          joined_at: string
          removed_at: string | null
          removed_reason: string | null
          role: Database["public"]["Enums"]["coop_role"]
          user_id: string
        }
        Insert: {
          cooperative_id: string
          id?: string
          joined_at?: string
          removed_at?: string | null
          removed_reason?: string | null
          role?: Database["public"]["Enums"]["coop_role"]
          user_id: string
        }
        Update: {
          cooperative_id?: string
          id?: string
          joined_at?: string
          removed_at?: string | null
          removed_reason?: string | null
          role?: Database["public"]["Enums"]["coop_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cooperative_members_cooperative_id_fkey"
            columns: ["cooperative_id"]
            isOneToOne: false
            referencedRelation: "cooperatives"
            referencedColumns: ["id"]
          },
        ]
      }
      cooperatives: {
        Row: {
          commission_pct: number
          commune: string | null
          contact_phone: string | null
          country: string | null
          created_at: string
          department: string | null
          description: string | null
          entity_type: string
          filieres: string[]
          id: string
          logo_url: string | null
          name: string
          owner_id: string
          region: string | null
          updated_at: string
        }
        Insert: {
          commission_pct?: number
          commune?: string | null
          contact_phone?: string | null
          country?: string | null
          created_at?: string
          department?: string | null
          description?: string | null
          entity_type?: string
          filieres?: string[]
          id?: string
          logo_url?: string | null
          name: string
          owner_id: string
          region?: string | null
          updated_at?: string
        }
        Update: {
          commission_pct?: number
          commune?: string | null
          contact_phone?: string | null
          country?: string | null
          created_at?: string
          department?: string | null
          description?: string | null
          entity_type?: string
          filieres?: string[]
          id?: string
          logo_url?: string | null
          name?: string
          owner_id?: string
          region?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      credit_applications: {
        Row: {
          amount_fcfa: number
          created_at: string
          decision_note: string | null
          id: string
          monthly_income_fcfa: number | null
          purpose: string
          status: string
          term_months: number
          updated_at: string
          user_id: string
        }
        Insert: {
          amount_fcfa: number
          created_at?: string
          decision_note?: string | null
          id?: string
          monthly_income_fcfa?: number | null
          purpose: string
          status?: string
          term_months: number
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_fcfa?: number
          created_at?: string
          decision_note?: string | null
          id?: string
          monthly_income_fcfa?: number | null
          purpose?: string
          status?: string
          term_months?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      delivery_agencies: {
        Row: {
          admin_note: string | null
          approval_status: Database["public"]["Enums"]["agency_approval_status"]
          availability: string
          base_fee_fcfa: number
          capacity_kg: number | null
          created_at: string
          fare_label: string | null
          fee_tiers: Json
          id: string
          is_active: boolean
          name: string
          owner_id: string
          per_km_fee_fcfa: number
          phone: string | null
          region: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          service_type: Database["public"]["Enums"]["delivery_service_type"]
          updated_at: string
          vehicle_type: string | null
          zone: string | null
        }
        Insert: {
          admin_note?: string | null
          approval_status?: Database["public"]["Enums"]["agency_approval_status"]
          availability?: string
          base_fee_fcfa?: number
          capacity_kg?: number | null
          created_at?: string
          fare_label?: string | null
          fee_tiers?: Json
          id?: string
          is_active?: boolean
          name: string
          owner_id: string
          per_km_fee_fcfa?: number
          phone?: string | null
          region?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          service_type?: Database["public"]["Enums"]["delivery_service_type"]
          updated_at?: string
          vehicle_type?: string | null
          zone?: string | null
        }
        Update: {
          admin_note?: string | null
          approval_status?: Database["public"]["Enums"]["agency_approval_status"]
          availability?: string
          base_fee_fcfa?: number
          capacity_kg?: number | null
          created_at?: string
          fare_label?: string | null
          fee_tiers?: Json
          id?: string
          is_active?: boolean
          name?: string
          owner_id?: string
          per_km_fee_fcfa?: number
          phone?: string | null
          region?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          service_type?: Database["public"]["Enums"]["delivery_service_type"]
          updated_at?: string
          vehicle_type?: string | null
          zone?: string | null
        }
        Relationships: []
      }
      delivery_locations: {
        Row: {
          accuracy_m: number | null
          agent_id: string
          lat: number
          lng: number
          order_id: string
          updated_at: string
        }
        Insert: {
          accuracy_m?: number | null
          agent_id: string
          lat: number
          lng: number
          order_id: string
          updated_at?: string
        }
        Update: {
          accuracy_m?: number | null
          agent_id?: string
          lat?: number
          lng?: number
          order_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_locations_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment: {
        Row: {
          availability: string | null
          capacity: string | null
          category: string
          created_at: string
          delivery_info: string | null
          description: string | null
          dimensions: string | null
          featured: boolean
          filiere: string | null
          generic_name: string | null
          id: string
          images: string[]
          lead_time: string | null
          name: string
          need_type: string | null
          origin: string | null
          power: string | null
          power_source: string | null
          price_cfa: number | null
          products: string[]
          spare_parts: string | null
          status: string
          supplier_id: string | null
          updated_at: string
          usage: string | null
          voltage: string | null
          warranty: string | null
          weight: string | null
        }
        Insert: {
          availability?: string | null
          capacity?: string | null
          category: string
          created_at?: string
          delivery_info?: string | null
          description?: string | null
          dimensions?: string | null
          featured?: boolean
          filiere?: string | null
          generic_name?: string | null
          id?: string
          images?: string[]
          lead_time?: string | null
          name: string
          need_type?: string | null
          origin?: string | null
          power?: string | null
          power_source?: string | null
          price_cfa?: number | null
          products?: string[]
          spare_parts?: string | null
          status?: string
          supplier_id?: string | null
          updated_at?: string
          usage?: string | null
          voltage?: string | null
          warranty?: string | null
          weight?: string | null
        }
        Update: {
          availability?: string | null
          capacity?: string | null
          category?: string
          created_at?: string
          delivery_info?: string | null
          description?: string | null
          dimensions?: string | null
          featured?: boolean
          filiere?: string | null
          generic_name?: string | null
          id?: string
          images?: string[]
          lead_time?: string | null
          name?: string
          need_type?: string | null
          origin?: string | null
          power?: string | null
          power_source?: string | null
          price_cfa?: number | null
          products?: string[]
          spare_parts?: string | null
          status?: string
          supplier_id?: string | null
          updated_at?: string
          usage?: string | null
          voltage?: string | null
          warranty?: string | null
          weight?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "equipment_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "equipment_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_favorites: {
        Row: {
          created_at: string
          equipment_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          equipment_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          equipment_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipment_favorites_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_quote_requests: {
        Row: {
          admin_response: string | null
          budget_cfa: number | null
          capacity: string | null
          city: string | null
          contact_email: string | null
          contact_name: string
          contact_phone: string
          created_at: string
          equipment_id: string | null
          equipment_name: string
          filiere: string | null
          id: string
          needs_delivery: boolean
          needs_installation: boolean
          needs_training: boolean
          notes: string | null
          org_name: string | null
          quantity: number
          quoted_price_cfa: number | null
          region: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          admin_response?: string | null
          budget_cfa?: number | null
          capacity?: string | null
          city?: string | null
          contact_email?: string | null
          contact_name: string
          contact_phone: string
          created_at?: string
          equipment_id?: string | null
          equipment_name: string
          filiere?: string | null
          id?: string
          needs_delivery?: boolean
          needs_installation?: boolean
          needs_training?: boolean
          notes?: string | null
          org_name?: string | null
          quantity?: number
          quoted_price_cfa?: number | null
          region?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_response?: string | null
          budget_cfa?: number | null
          capacity?: string | null
          city?: string | null
          contact_email?: string | null
          contact_name?: string
          contact_phone?: string
          created_at?: string
          equipment_id?: string | null
          equipment_name?: string
          filiere?: string | null
          id?: string
          needs_delivery?: boolean
          needs_installation?: boolean
          needs_training?: boolean
          notes?: string | null
          org_name?: string | null
          quantity?: number
          quoted_price_cfa?: number | null
          region?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipment_quote_requests_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_suppliers: {
        Row: {
          categories: string[]
          city: string | null
          commercial_info: string | null
          contact_email: string | null
          country: string | null
          created_at: string
          id: string
          lead_time: string | null
          logo_url: string | null
          name: string
          phone: string | null
          sale_conditions: string | null
          spare_parts: string | null
          status: string
          warranty: string | null
          website: string | null
        }
        Insert: {
          categories?: string[]
          city?: string | null
          commercial_info?: string | null
          contact_email?: string | null
          country?: string | null
          created_at?: string
          id?: string
          lead_time?: string | null
          logo_url?: string | null
          name: string
          phone?: string | null
          sale_conditions?: string | null
          spare_parts?: string | null
          status?: string
          warranty?: string | null
          website?: string | null
        }
        Update: {
          categories?: string[]
          city?: string | null
          commercial_info?: string | null
          contact_email?: string | null
          country?: string | null
          created_at?: string
          id?: string
          lead_time?: string | null
          logo_url?: string | null
          name?: string
          phone?: string | null
          sale_conditions?: string | null
          spare_parts?: string | null
          status?: string
          warranty?: string | null
          website?: string | null
        }
        Relationships: []
      }
      focal_points: {
        Row: {
          active: boolean
          assigned_producers: number
          cooperative_id: string | null
          country: string | null
          created_at: string
          id: string
          notes: string | null
          phone: string | null
          region: string
          updated_at: string
          user_id: string
        }
        Insert: {
          active?: boolean
          assigned_producers?: number
          cooperative_id?: string | null
          country?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          phone?: string | null
          region: string
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          assigned_producers?: number
          cooperative_id?: string | null
          country?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          phone?: string | null
          region?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "focal_points_cooperative_id_fkey"
            columns: ["cooperative_id"]
            isOneToOne: false
            referencedRelation: "cooperatives"
            referencedColumns: ["id"]
          },
        ]
      }
      focal_points_audit: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          focal_point_id: string | null
          id: string
          new_row: Json | null
          old_row: Json | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          focal_point_id?: string | null
          id?: string
          new_row?: Json | null
          old_row?: Json | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          focal_point_id?: string | null
          id?: string
          new_row?: Json | null
          old_row?: Json | null
        }
        Relationships: []
      }
      general_ledger: {
        Row: {
          account: string
          category: string
          created_at: string
          credit_fcfa: number
          debit_fcfa: number
          description: string | null
          entry_group: string
          id: number
          metadata: Json
          related_order_id: string | null
          related_tx_id: string | null
          wallet_id: string | null
        }
        Insert: {
          account: string
          category: string
          created_at?: string
          credit_fcfa?: number
          debit_fcfa?: number
          description?: string | null
          entry_group?: string
          id?: number
          metadata?: Json
          related_order_id?: string | null
          related_tx_id?: string | null
          wallet_id?: string | null
        }
        Update: {
          account?: string
          category?: string
          created_at?: string
          credit_fcfa?: number
          debit_fcfa?: number
          description?: string | null
          entry_group?: string
          id?: number
          metadata?: Json
          related_order_id?: string | null
          related_tx_id?: string | null
          wallet_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "general_ledger_related_tx_id_fkey"
            columns: ["related_tx_id"]
            isOneToOne: false
            referencedRelation: "wallet_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "general_ledger_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "v_wallet_reconciliation"
            referencedColumns: ["wallet_id"]
          },
          {
            foreignKeyName: "general_ledger_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      geo_communes: {
        Row: {
          code: string
          created_at: string
          department_code: string
          name: string
        }
        Insert: {
          code: string
          created_at?: string
          department_code: string
          name: string
        }
        Update: {
          code?: string
          created_at?: string
          department_code?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "geo_communes_department_code_fkey"
            columns: ["department_code"]
            isOneToOne: false
            referencedRelation: "geo_departments"
            referencedColumns: ["code"]
          },
        ]
      }
      geo_departments: {
        Row: {
          code: string
          created_at: string
          name: string
          region_code: string
        }
        Insert: {
          code: string
          created_at?: string
          name: string
          region_code: string
        }
        Update: {
          code?: string
          created_at?: string
          name?: string
          region_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "geo_departments_region_code_fkey"
            columns: ["region_code"]
            isOneToOne: false
            referencedRelation: "geo_regions"
            referencedColumns: ["code"]
          },
        ]
      }
      geo_regions: {
        Row: {
          code: string
          created_at: string
          name: string
        }
        Insert: {
          code: string
          created_at?: string
          name: string
        }
        Update: {
          code?: string
          created_at?: string
          name?: string
        }
        Relationships: []
      }
      institution_members: {
        Row: {
          arrondissement: string | null
          created_at: string
          department: string | null
          hierarchy_level: string
          id: string
          institution_id: string
          is_active: boolean
          parent_member_id: string | null
          region: string | null
          role: string
          title: string | null
          user_id: string
        }
        Insert: {
          arrondissement?: string | null
          created_at?: string
          department?: string | null
          hierarchy_level?: string
          id?: string
          institution_id: string
          is_active?: boolean
          parent_member_id?: string | null
          region?: string | null
          role?: string
          title?: string | null
          user_id: string
        }
        Update: {
          arrondissement?: string | null
          created_at?: string
          department?: string | null
          hierarchy_level?: string
          id?: string
          institution_id?: string
          is_active?: boolean
          parent_member_id?: string | null
          region?: string | null
          role?: string
          title?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "institution_members_institution_id_fkey"
            columns: ["institution_id"]
            isOneToOne: false
            referencedRelation: "institutions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "institution_members_parent_member_id_fkey"
            columns: ["parent_member_id"]
            isOneToOne: false
            referencedRelation: "institution_members"
            referencedColumns: ["id"]
          },
        ]
      }
      institutions: {
        Row: {
          acronym: string | null
          contact_email: string | null
          contact_phone: string | null
          country: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_active: boolean
          kind: string
          logo_url: string | null
          modules: string[]
          name: string
          region: string | null
          slug: string
          updated_at: string
        }
        Insert: {
          acronym?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          kind?: string
          logo_url?: string | null
          modules?: string[]
          name: string
          region?: string | null
          slug: string
          updated_at?: string
        }
        Update: {
          acronym?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          kind?: string
          logo_url?: string | null
          modules?: string[]
          name?: string
          region?: string | null
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      job_alerts: {
        Row: {
          contract_type: string | null
          created_at: string
          id: string
          keyword: string | null
          region: string | null
          sector: string | null
          user_id: string
        }
        Insert: {
          contract_type?: string | null
          created_at?: string
          id?: string
          keyword?: string | null
          region?: string | null
          sector?: string | null
          user_id: string
        }
        Update: {
          contract_type?: string | null
          created_at?: string
          id?: string
          keyword?: string | null
          region?: string | null
          sector?: string | null
          user_id?: string
        }
        Relationships: []
      }
      job_applications: {
        Row: {
          answers: Json
          applicant_id: string
          cover_letter_path: string | null
          created_at: string
          cv_path: string | null
          email: string | null
          full_name: string | null
          id: string
          job_id: string
          message: string | null
          phone: string | null
          pipeline_stage: string
          recruiter_note: string | null
          scores: Json
          stage_changed_at: string | null
          status: Database["public"]["Enums"]["application_status"]
          total_score: number | null
          updated_at: string
        }
        Insert: {
          answers?: Json
          applicant_id: string
          cover_letter_path?: string | null
          created_at?: string
          cv_path?: string | null
          email?: string | null
          full_name?: string | null
          id?: string
          job_id: string
          message?: string | null
          phone?: string | null
          pipeline_stage?: string
          recruiter_note?: string | null
          scores?: Json
          stage_changed_at?: string | null
          status?: Database["public"]["Enums"]["application_status"]
          total_score?: number | null
          updated_at?: string
        }
        Update: {
          answers?: Json
          applicant_id?: string
          cover_letter_path?: string | null
          created_at?: string
          cv_path?: string | null
          email?: string | null
          full_name?: string | null
          id?: string
          job_id?: string
          message?: string | null
          phone?: string | null
          pipeline_stage?: string
          recruiter_note?: string | null
          scores?: Json
          stage_changed_at?: string | null
          status?: Database["public"]["Enums"]["application_status"]
          total_score?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_applications_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      job_views: {
        Row: {
          job_id: string
          user_id: string
          viewed_at: string
        }
        Insert: {
          job_id: string
          user_id: string
          viewed_at?: string
        }
        Update: {
          job_id?: string
          user_id?: string
          viewed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_views_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      jobs: {
        Row: {
          category: string
          contract_type: string | null
          created_at: string
          custom_questions: Json
          deadline: string | null
          description: string | null
          experience_level: string | null
          how_to_apply: string | null
          id: string
          location: string | null
          missions: string | null
          moderation_status: string
          opportunity_type: string
          positions: number | null
          poster_id: string
          profile_sought: string | null
          region: string | null
          require_cover_letter: boolean
          require_cv: boolean
          salary_cfa: number | null
          scoring_criteria: Json
          sector: string | null
          skills: string[]
          status: Database["public"]["Enums"]["job_status"]
          title: string
          updated_at: string
          views: number
        }
        Insert: {
          category?: string
          contract_type?: string | null
          created_at?: string
          custom_questions?: Json
          deadline?: string | null
          description?: string | null
          experience_level?: string | null
          how_to_apply?: string | null
          id?: string
          location?: string | null
          missions?: string | null
          moderation_status?: string
          opportunity_type?: string
          positions?: number | null
          poster_id: string
          profile_sought?: string | null
          region?: string | null
          require_cover_letter?: boolean
          require_cv?: boolean
          salary_cfa?: number | null
          scoring_criteria?: Json
          sector?: string | null
          skills?: string[]
          status?: Database["public"]["Enums"]["job_status"]
          title: string
          updated_at?: string
          views?: number
        }
        Update: {
          category?: string
          contract_type?: string | null
          created_at?: string
          custom_questions?: Json
          deadline?: string | null
          description?: string | null
          experience_level?: string | null
          how_to_apply?: string | null
          id?: string
          location?: string | null
          missions?: string | null
          moderation_status?: string
          opportunity_type?: string
          positions?: number | null
          poster_id?: string
          profile_sought?: string | null
          region?: string | null
          require_cover_letter?: boolean
          require_cv?: boolean
          salary_cfa?: number | null
          scoring_criteria?: Json
          sector?: string | null
          skills?: string[]
          status?: Database["public"]["Enums"]["job_status"]
          title?: string
          updated_at?: string
          views?: number
        }
        Relationships: []
      }
      listings: {
        Row: {
          category: string
          commune_code: string | null
          cooperative_id: string | null
          created_at: string
          department_code: string | null
          description: string | null
          id: string
          image_url: string | null
          image_urls: string[]
          is_active: boolean
          livestock_details: Json | null
          min_order_qty: number
          price_cfa: number
          price_tiers: Json
          product_catalog_id: string | null
          region: string | null
          region_code: string | null
          seller_id: string
          stock: number
          title: string
          unit: string
          updated_at: string
          view_count: number
          weight_kg: number
        }
        Insert: {
          category: string
          commune_code?: string | null
          cooperative_id?: string | null
          created_at?: string
          department_code?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          image_urls?: string[]
          is_active?: boolean
          livestock_details?: Json | null
          min_order_qty?: number
          price_cfa: number
          price_tiers?: Json
          product_catalog_id?: string | null
          region?: string | null
          region_code?: string | null
          seller_id: string
          stock?: number
          title: string
          unit?: string
          updated_at?: string
          view_count?: number
          weight_kg?: number
        }
        Update: {
          category?: string
          commune_code?: string | null
          cooperative_id?: string | null
          created_at?: string
          department_code?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          image_urls?: string[]
          is_active?: boolean
          livestock_details?: Json | null
          min_order_qty?: number
          price_cfa?: number
          price_tiers?: Json
          product_catalog_id?: string | null
          region?: string | null
          region_code?: string | null
          seller_id?: string
          stock?: number
          title?: string
          unit?: string
          updated_at?: string
          view_count?: number
          weight_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "listings_commune_code_fkey"
            columns: ["commune_code"]
            isOneToOne: false
            referencedRelation: "geo_communes"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "listings_cooperative_id_fkey"
            columns: ["cooperative_id"]
            isOneToOne: false
            referencedRelation: "cooperatives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listings_department_code_fkey"
            columns: ["department_code"]
            isOneToOne: false
            referencedRelation: "geo_departments"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "listings_product_catalog_id_fkey"
            columns: ["product_catalog_id"]
            isOneToOne: false
            referencedRelation: "product_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listings_region_code_fkey"
            columns: ["region_code"]
            isOneToOne: false
            referencedRelation: "geo_regions"
            referencedColumns: ["code"]
          },
        ]
      }
      market_prices: {
        Row: {
          category: string | null
          created_at: string
          created_by: string | null
          delta_pct: number | null
          id: string
          price_fcfa: number
          product: string
          product_catalog_id: string | null
          recorded_at: string
          region: string
          region_code: string | null
          source: string | null
          trend: string
          unit: string
        }
        Insert: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          delta_pct?: number | null
          id?: string
          price_fcfa: number
          product: string
          product_catalog_id?: string | null
          recorded_at?: string
          region: string
          region_code?: string | null
          source?: string | null
          trend?: string
          unit?: string
        }
        Update: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          delta_pct?: number | null
          id?: string
          price_fcfa?: number
          product?: string
          product_catalog_id?: string | null
          recorded_at?: string
          region?: string
          region_code?: string | null
          source?: string | null
          trend?: string
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "market_prices_product_catalog_id_fkey"
            columns: ["product_catalog_id"]
            isOneToOne: false
            referencedRelation: "product_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_prices_region_code_fkey"
            columns: ["region_code"]
            isOneToOne: false
            referencedRelation: "geo_regions"
            referencedColumns: ["code"]
          },
        ]
      }
      marketing_campaigns: {
        Row: {
          audience: Json
          body: string
          created_at: string
          created_by: string | null
          failed: number
          heading: string
          id: string
          image_url: string | null
          last_error: string | null
          link: string | null
          pushed: number
          send_email: boolean
          send_push: boolean
          sent: number
          source_id: string | null
          source_module: string | null
          status: string
          subject: string
          total: number
          updated_at: string
        }
        Insert: {
          audience?: Json
          body: string
          created_at?: string
          created_by?: string | null
          failed?: number
          heading: string
          id?: string
          image_url?: string | null
          last_error?: string | null
          link?: string | null
          pushed?: number
          send_email?: boolean
          send_push?: boolean
          sent?: number
          source_id?: string | null
          source_module?: string | null
          status?: string
          subject: string
          total?: number
          updated_at?: string
        }
        Update: {
          audience?: Json
          body?: string
          created_at?: string
          created_by?: string | null
          failed?: number
          heading?: string
          id?: string
          image_url?: string | null
          last_error?: string | null
          link?: string | null
          pushed?: number
          send_email?: boolean
          send_push?: boolean
          sent?: number
          source_id?: string | null
          source_module?: string | null
          status?: string
          subject?: string
          total?: number
          updated_at?: string
        }
        Relationships: []
      }
      marketing_contacts: {
        Row: {
          created_at: string
          email: string
          name: string | null
          tag: string | null
        }
        Insert: {
          created_at?: string
          email: string
          name?: string | null
          tag?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          name?: string | null
          tag?: string | null
        }
        Relationships: []
      }
      marketing_recipients: {
        Row: {
          campaign_id: string
          email: string | null
          error: string | null
          id: string
          sent_at: string | null
          status: string
          user_id: string | null
        }
        Insert: {
          campaign_id: string
          email?: string | null
          error?: string | null
          id?: string
          sent_at?: string | null
          status?: string
          user_id?: string | null
        }
        Update: {
          campaign_id?: string
          email?: string | null
          error?: string | null
          id?: string
          sent_at?: string | null
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "marketing_recipients_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_unsubscribes: {
        Row: {
          created_at: string
          email: string
          token: string
          unsubscribed_at: string | null
        }
        Insert: {
          created_at?: string
          email: string
          token?: string
          unsubscribed_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          token?: string
          unsubscribed_at?: string | null
        }
        Relationships: []
      }
      needs_surveys: {
        Row: {
          activity: string | null
          agent: string | null
          choice_other: string | null
          choices: string[]
          consent: boolean
          created_at: string
          full_name: string
          id: string
          locality: string | null
          organization: string | null
          other_phone: string | null
          phone: string
          preferred_contact: string | null
          profile: string
          q1: string | null
          q2: string | null
          q3: string | null
          q4: string | null
          q5: string | null
          region: string | null
          submitted_by: string | null
          survey_date: string | null
          whatsapp: string | null
        }
        Insert: {
          activity?: string | null
          agent?: string | null
          choice_other?: string | null
          choices?: string[]
          consent?: boolean
          created_at?: string
          full_name: string
          id?: string
          locality?: string | null
          organization?: string | null
          other_phone?: string | null
          phone: string
          preferred_contact?: string | null
          profile: string
          q1?: string | null
          q2?: string | null
          q3?: string | null
          q4?: string | null
          q5?: string | null
          region?: string | null
          submitted_by?: string | null
          survey_date?: string | null
          whatsapp?: string | null
        }
        Update: {
          activity?: string | null
          agent?: string | null
          choice_other?: string | null
          choices?: string[]
          consent?: boolean
          created_at?: string
          full_name?: string
          id?: string
          locality?: string | null
          organization?: string | null
          other_phone?: string | null
          phone?: string
          preferred_contact?: string | null
          profile?: string
          q1?: string | null
          q2?: string | null
          q3?: string | null
          q4?: string | null
          q5?: string | null
          region?: string | null
          submitted_by?: string | null
          survey_date?: string | null
          whatsapp?: string | null
        }
        Relationships: []
      }
      news_posts: {
        Row: {
          author_id: string | null
          body: string
          category: string
          cover_url: string | null
          created_at: string
          excerpt: string | null
          id: string
          published_at: string | null
          slug: string
          source_ref: string | null
          source_type: string | null
          status: string
          title: string
          updated_at: string
          view_count: number
        }
        Insert: {
          author_id?: string | null
          body?: string
          category?: string
          cover_url?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          published_at?: string | null
          slug: string
          source_ref?: string | null
          source_type?: string | null
          status?: string
          title: string
          updated_at?: string
          view_count?: number
        }
        Update: {
          author_id?: string | null
          body?: string
          category?: string
          cover_url?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          published_at?: string | null
          slug?: string
          source_ref?: string | null
          source_type?: string | null
          status?: string
          title?: string
          updated_at?: string
          view_count?: number
        }
        Relationships: []
      }
      notchpay_events: {
        Row: {
          created_at: string
          event: string
          http_status: number | null
          id: number
          latency_ms: number | null
          message: string | null
          payload: Json
          reference: string
          source: string
        }
        Insert: {
          created_at?: string
          event: string
          http_status?: number | null
          id?: number
          latency_ms?: number | null
          message?: string | null
          payload?: Json
          reference: string
          source: string
        }
        Update: {
          created_at?: string
          event?: string
          http_status?: number | null
          id?: number
          latency_ms?: number | null
          message?: string | null
          payload?: Json
          reference?: string
          source?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          link: string | null
          read: boolean
          title: string
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read?: boolean
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read?: boolean
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      order_delivery_codes: {
        Row: {
          code: string
          created_at: string
          order_id: string
        }
        Insert: {
          code: string
          created_at?: string
          order_id: string
        }
        Update: {
          code?: string
          created_at?: string
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_delivery_codes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_escrow: {
        Row: {
          agency_id: string | null
          coop_fee_fcfa: number
          cooperative_id: string | null
          created_at: string
          delivery_fee_fcfa: number
          id: string
          order_id: string
          platform_fee_fcfa: number
          released_at: string | null
          seller_net_fcfa: number
          status: Database["public"]["Enums"]["escrow_status"]
          subtotal_fcfa: number
        }
        Insert: {
          agency_id?: string | null
          coop_fee_fcfa?: number
          cooperative_id?: string | null
          created_at?: string
          delivery_fee_fcfa?: number
          id?: string
          order_id: string
          platform_fee_fcfa?: number
          released_at?: string | null
          seller_net_fcfa?: number
          status?: Database["public"]["Enums"]["escrow_status"]
          subtotal_fcfa: number
        }
        Update: {
          agency_id?: string | null
          coop_fee_fcfa?: number
          cooperative_id?: string | null
          created_at?: string
          delivery_fee_fcfa?: number
          id?: string
          order_id?: string
          platform_fee_fcfa?: number
          released_at?: string | null
          seller_net_fcfa?: number
          status?: Database["public"]["Enums"]["escrow_status"]
          subtotal_fcfa?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_escrow_agency_id_fkey"
            columns: ["agency_id"]
            isOneToOne: false
            referencedRelation: "delivery_agencies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_escrow_cooperative_id_fkey"
            columns: ["cooperative_id"]
            isOneToOne: false
            referencedRelation: "cooperatives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_escrow_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_events: {
        Row: {
          actor_id: string | null
          actor_role: string | null
          created_at: string
          id: string
          kind: string
          message: string | null
          metadata: Json
          order_id: string
        }
        Insert: {
          actor_id?: string | null
          actor_role?: string | null
          created_at?: string
          id?: string
          kind: string
          message?: string | null
          metadata?: Json
          order_id: string
        }
        Update: {
          actor_id?: string | null
          actor_role?: string | null
          created_at?: string
          id?: string
          kind?: string
          message?: string | null
          metadata?: Json
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          id: string
          listing_id: string
          order_id: string
          quantity: number
          title_snapshot: string
          unit_price_cfa: number
        }
        Insert: {
          id?: string
          listing_id: string
          order_id: string
          quantity: number
          title_snapshot: string
          unit_price_cfa: number
        }
        Update: {
          id?: string
          listing_id?: string
          order_id?: string
          quantity?: number
          title_snapshot?: string
          unit_price_cfa?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_signatures: {
        Row: {
          id: string
          notes: string | null
          order_id: string
          proof_url: string | null
          role: Database["public"]["Enums"]["signature_role"]
          signed_at: string
          signer_id: string
        }
        Insert: {
          id?: string
          notes?: string | null
          order_id: string
          proof_url?: string | null
          role: Database["public"]["Enums"]["signature_role"]
          signed_at?: string
          signer_id: string
        }
        Update: {
          id?: string
          notes?: string | null
          order_id?: string
          proof_url?: string | null
          role?: Database["public"]["Enums"]["signature_role"]
          signed_at?: string
          signer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_signatures_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          buyer_id: string
          buyer_pin_hash: string | null
          cooperative_id: string | null
          created_at: string
          delivered_at: string | null
          delivery_address: string | null
          delivery_agency_id: string | null
          delivery_fee_fcfa: number
          dispute_reason: string | null
          dispute_status: string | null
          disputed_at: string | null
          disputed_by: string | null
          fulfillment_mode: string
          id: string
          notes: string | null
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          seller_id: string | null
          settled_at: string | null
          status: Database["public"]["Enums"]["order_status"]
          total_cfa: number
          total_weight_kg: number
          updated_at: string
        }
        Insert: {
          buyer_id: string
          buyer_pin_hash?: string | null
          cooperative_id?: string | null
          created_at?: string
          delivered_at?: string | null
          delivery_address?: string | null
          delivery_agency_id?: string | null
          delivery_fee_fcfa?: number
          dispute_reason?: string | null
          dispute_status?: string | null
          disputed_at?: string | null
          disputed_by?: string | null
          fulfillment_mode?: string
          id?: string
          notes?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          seller_id?: string | null
          settled_at?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          total_cfa?: number
          total_weight_kg?: number
          updated_at?: string
        }
        Update: {
          buyer_id?: string
          buyer_pin_hash?: string | null
          cooperative_id?: string | null
          created_at?: string
          delivered_at?: string | null
          delivery_address?: string | null
          delivery_agency_id?: string | null
          delivery_fee_fcfa?: number
          dispute_reason?: string | null
          dispute_status?: string | null
          disputed_at?: string | null
          disputed_by?: string | null
          fulfillment_mode?: string
          id?: string
          notes?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          seller_id?: string | null
          settled_at?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          total_cfa?: number
          total_weight_kg?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_cooperative_id_fkey"
            columns: ["cooperative_id"]
            isOneToOne: false
            referencedRelation: "cooperatives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_delivery_agency_id_fkey"
            columns: ["delivery_agency_id"]
            isOneToOne: false
            referencedRelation: "delivery_agencies"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_requests: {
        Row: {
          admin_note: string | null
          amount_fcfa: number
          channel: string
          created_at: string
          hold_tx_id: string | null
          id: string
          phone: string
          provider: string | null
          provider_ref: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["payout_status"]
          updated_at: string
          user_id: string
          wallet_id: string
        }
        Insert: {
          admin_note?: string | null
          amount_fcfa: number
          channel: string
          created_at?: string
          hold_tx_id?: string | null
          id?: string
          phone: string
          provider?: string | null
          provider_ref?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["payout_status"]
          updated_at?: string
          user_id: string
          wallet_id: string
        }
        Update: {
          admin_note?: string | null
          amount_fcfa?: number
          channel?: string
          created_at?: string
          hold_tx_id?: string | null
          id?: string
          phone?: string
          provider?: string | null
          provider_ref?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["payout_status"]
          updated_at?: string
          user_id?: string
          wallet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payout_requests_hold_tx_id_fkey"
            columns: ["hold_tx_id"]
            isOneToOne: false
            referencedRelation: "wallet_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payout_requests_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "v_wallet_reconciliation"
            referencedColumns: ["wallet_id"]
          },
          {
            foreignKeyName: "payout_requests_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_settings: {
        Row: {
          id: boolean
          offline_gmv_24h: number
          offline_gmv_30d: number
          offline_gmv_7d: number
          offline_gmv_total: number
          offline_orders_24h: number
          offline_orders_total: number
          platform_commission_pct: number
          points_rate_pct: number
          updated_at: string
        }
        Insert: {
          id?: boolean
          offline_gmv_24h?: number
          offline_gmv_30d?: number
          offline_gmv_7d?: number
          offline_gmv_total?: number
          offline_orders_24h?: number
          offline_orders_total?: number
          platform_commission_pct?: number
          points_rate_pct?: number
          updated_at?: string
        }
        Update: {
          id?: boolean
          offline_gmv_24h?: number
          offline_gmv_30d?: number
          offline_gmv_7d?: number
          offline_gmv_total?: number
          offline_orders_24h?: number
          offline_orders_total?: number
          platform_commission_pct?: number
          points_rate_pct?: number
          updated_at?: string
        }
        Relationships: []
      }
      point_ledger: {
        Row: {
          created_at: string
          description: string | null
          direction: Database["public"]["Enums"]["point_direction"]
          id: string
          order_id: string | null
          points: number
          status: Database["public"]["Enums"]["point_status"]
          user_id: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          direction: Database["public"]["Enums"]["point_direction"]
          id?: string
          order_id?: string | null
          points: number
          status?: Database["public"]["Enums"]["point_status"]
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          direction?: Database["public"]["Enums"]["point_direction"]
          id?: string
          order_id?: string | null
          points?: number
          status?: Database["public"]["Enums"]["point_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "point_ledger_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      processing_batches: {
        Row: {
          created_at: string
          id: string
          input_listing_id: string | null
          input_quantity: number
          notes: string | null
          output_listing_id: string | null
          output_quantity: number
          process_type: string
          transformer_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          input_listing_id?: string | null
          input_quantity?: number
          notes?: string | null
          output_listing_id?: string | null
          output_quantity?: number
          process_type?: string
          transformer_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          input_listing_id?: string | null
          input_quantity?: number
          notes?: string | null
          output_listing_id?: string | null
          output_quantity?: number
          process_type?: string
          transformer_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "processing_batches_input_listing_id_fkey"
            columns: ["input_listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "processing_batches_output_listing_id_fkey"
            columns: ["output_listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      product_catalog: {
        Row: {
          category: string
          created_at: string
          default_unit_label: string | null
          description: string | null
          id: string
          image_url: string | null
          image_urls: string[]
          name_en: string | null
          name_fr: string
          name_local: string | null
          reference_price_cfa: number | null
          season_end_month: number | null
          season_start_month: number | null
          slug: string
          unit_default: string
          updated_at: string
        }
        Insert: {
          category: string
          created_at?: string
          default_unit_label?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          image_urls?: string[]
          name_en?: string | null
          name_fr: string
          name_local?: string | null
          reference_price_cfa?: number | null
          season_end_month?: number | null
          season_start_month?: number | null
          slug: string
          unit_default?: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          default_unit_label?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          image_urls?: string[]
          name_en?: string | null
          name_fr?: string
          name_local?: string | null
          reference_price_cfa?: number | null
          season_end_month?: number | null
          season_start_month?: number | null
          slug?: string
          unit_default?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          commune_code: string | null
          country: string | null
          created_at: string
          delivery_pin_hash: string | null
          department_code: string | null
          email: string | null
          full_name: string | null
          id: string
          language: string
          phone: string | null
          region: string | null
          region_code: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          commune_code?: string | null
          country?: string | null
          created_at?: string
          delivery_pin_hash?: string | null
          department_code?: string | null
          email?: string | null
          full_name?: string | null
          id: string
          language?: string
          phone?: string | null
          region?: string | null
          region_code?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          commune_code?: string | null
          country?: string | null
          created_at?: string
          delivery_pin_hash?: string | null
          department_code?: string | null
          email?: string | null
          full_name?: string | null
          id?: string
          language?: string
          phone?: string | null
          region?: string | null
          region_code?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_commune_code_fkey"
            columns: ["commune_code"]
            isOneToOne: false
            referencedRelation: "geo_communes"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "profiles_department_code_fkey"
            columns: ["department_code"]
            isOneToOne: false
            referencedRelation: "geo_departments"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "profiles_region_code_fkey"
            columns: ["region_code"]
            isOneToOne: false
            referencedRelation: "geo_regions"
            referencedColumns: ["code"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          last_seen_at: string
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          last_seen_at?: string
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          last_seen_at?: string
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      recruiter_profiles: {
        Row: {
          created_at: string
          description: string | null
          email: string | null
          is_suspended: boolean
          is_verified: boolean
          logo_url: string | null
          org_name: string
          org_type: string
          phone: string | null
          region: string | null
          updated_at: string
          user_id: string
          website: string | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          email?: string | null
          is_suspended?: boolean
          is_verified?: boolean
          logo_url?: string | null
          org_name: string
          org_type?: string
          phone?: string | null
          region?: string | null
          updated_at?: string
          user_id: string
          website?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          email?: string | null
          is_suspended?: boolean
          is_verified?: boolean
          logo_url?: string | null
          org_name?: string
          org_type?: string
          phone?: string | null
          region?: string | null
          updated_at?: string
          user_id?: string
          website?: string | null
        }
        Relationships: []
      }
      reviews: {
        Row: {
          comment: string | null
          created_at: string
          id: string
          listing_id: string
          rating: number
          user_id: string
        }
        Insert: {
          comment?: string | null
          created_at?: string
          id?: string
          listing_id: string
          rating: number
          user_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          id?: string
          listing_id?: string
          rating?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      rfq_quotes: {
        Row: {
          created_at: string
          id: string
          message: string | null
          price_cfa: number
          rfq_id: string
          seller_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          message?: string | null
          price_cfa: number
          rfq_id: string
          seller_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string | null
          price_cfa?: number
          rfq_id?: string
          seller_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rfq_quotes_rfq_id_fkey"
            columns: ["rfq_id"]
            isOneToOne: false
            referencedRelation: "rfqs"
            referencedColumns: ["id"]
          },
        ]
      }
      rfqs: {
        Row: {
          buyer_id: string
          category: string | null
          created_at: string
          deadline: string | null
          details: string | null
          id: string
          quantity: number
          region: string | null
          status: string
          target_price_cfa: number | null
          title: string
          unit: string
        }
        Insert: {
          buyer_id: string
          category?: string | null
          created_at?: string
          deadline?: string | null
          details?: string | null
          id?: string
          quantity?: number
          region?: string | null
          status?: string
          target_price_cfa?: number | null
          title: string
          unit?: string
        }
        Update: {
          buyer_id?: string
          category?: string | null
          created_at?: string
          deadline?: string | null
          details?: string | null
          id?: string
          quantity?: number
          region?: string | null
          status?: string
          target_price_cfa?: number | null
          title?: string
          unit?: string
        }
        Relationships: []
      }
      role_requests: {
        Row: {
          created_at: string
          id: string
          note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          role: Database["public"]["Enums"]["app_role"]
          status: Database["public"]["Enums"]["role_request_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          role: Database["public"]["Enums"]["app_role"]
          status?: Database["public"]["Enums"]["role_request_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          status?: Database["public"]["Enums"]["role_request_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      shipments: {
        Row: {
          created_at: string
          dropoff_location: string
          id: string
          notes: string | null
          order_id: string | null
          pickup_location: string
          price_cfa: number
          requester_id: string
          status: Database["public"]["Enums"]["shipment_status"]
          transporter_id: string | null
          updated_at: string
          weight_kg: number | null
        }
        Insert: {
          created_at?: string
          dropoff_location: string
          id?: string
          notes?: string | null
          order_id?: string | null
          pickup_location: string
          price_cfa?: number
          requester_id: string
          status?: Database["public"]["Enums"]["shipment_status"]
          transporter_id?: string | null
          updated_at?: string
          weight_kg?: number | null
        }
        Update: {
          created_at?: string
          dropoff_location?: string
          id?: string
          notes?: string | null
          order_id?: string | null
          pickup_location?: string
          price_cfa?: number
          requester_id?: string
          status?: Database["public"]["Enums"]["shipment_status"]
          transporter_id?: string | null
          updated_at?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "shipments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      training_enrollments: {
        Row: {
          certificate_issued_at: string | null
          completed_at: string | null
          created_at: string
          id: string
          module_id: string
          progress: number
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          user_id: string
        }
        Insert: {
          certificate_issued_at?: string | null
          completed_at?: string | null
          created_at?: string
          id?: string
          module_id: string
          progress?: number
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          user_id: string
        }
        Update: {
          certificate_issued_at?: string | null
          completed_at?: string | null
          created_at?: string
          id?: string
          module_id?: string
          progress?: number
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_enrollments_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "training_modules"
            referencedColumns: ["id"]
          },
        ]
      }
      training_modules: {
        Row: {
          author_id: string
          category: string
          chapters: Json
          content_url: string | null
          created_at: string
          description: string | null
          duration_min: number | null
          id: string
          is_published: boolean
          quiz: Json
          title: string
          updated_at: string
        }
        Insert: {
          author_id: string
          category?: string
          chapters?: Json
          content_url?: string | null
          created_at?: string
          description?: string | null
          duration_min?: number | null
          id?: string
          is_published?: boolean
          quiz?: Json
          title: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          category?: string
          chapters?: Json
          content_url?: string | null
          created_at?: string
          description?: string | null
          duration_min?: number | null
          id?: string
          is_published?: boolean
          quiz?: Json
          title?: string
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
      wallet_reconciliation_log: {
        Row: {
          balance_after: number
          balance_before: number
          created_at: string
          id: string
          wallet_id: string
        }
        Insert: {
          balance_after: number
          balance_before: number
          created_at?: string
          id?: string
          wallet_id: string
        }
        Update: {
          balance_after?: number
          balance_before?: number
          created_at?: string
          id?: string
          wallet_id?: string
        }
        Relationships: []
      }
      wallet_transactions: {
        Row: {
          amount_fcfa: number
          category: Database["public"]["Enums"]["wallet_tx_category"]
          created_at: string
          created_by: string | null
          description: string | null
          direction: Database["public"]["Enums"]["wallet_tx_direction"]
          id: string
          metadata: Json | null
          provider: string | null
          provider_ref: string | null
          related_order_id: string | null
          related_wallet_id: string | null
          status: Database["public"]["Enums"]["wallet_tx_status"]
          wallet_id: string
        }
        Insert: {
          amount_fcfa: number
          category?: Database["public"]["Enums"]["wallet_tx_category"]
          created_at?: string
          created_by?: string | null
          description?: string | null
          direction: Database["public"]["Enums"]["wallet_tx_direction"]
          id?: string
          metadata?: Json | null
          provider?: string | null
          provider_ref?: string | null
          related_order_id?: string | null
          related_wallet_id?: string | null
          status?: Database["public"]["Enums"]["wallet_tx_status"]
          wallet_id: string
        }
        Update: {
          amount_fcfa?: number
          category?: Database["public"]["Enums"]["wallet_tx_category"]
          created_at?: string
          created_by?: string | null
          description?: string | null
          direction?: Database["public"]["Enums"]["wallet_tx_direction"]
          id?: string
          metadata?: Json | null
          provider?: string | null
          provider_ref?: string | null
          related_order_id?: string | null
          related_wallet_id?: string | null
          status?: Database["public"]["Enums"]["wallet_tx_status"]
          wallet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_transactions_related_wallet_id_fkey"
            columns: ["related_wallet_id"]
            isOneToOne: false
            referencedRelation: "v_wallet_reconciliation"
            referencedColumns: ["wallet_id"]
          },
          {
            foreignKeyName: "wallet_transactions_related_wallet_id_fkey"
            columns: ["related_wallet_id"]
            isOneToOne: false
            referencedRelation: "wallets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_transactions_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "v_wallet_reconciliation"
            referencedColumns: ["wallet_id"]
          },
          {
            foreignKeyName: "wallet_transactions_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      wallets: {
        Row: {
          balance_fcfa: number
          created_at: string
          currency: string
          id: string
          kind: Database["public"]["Enums"]["wallet_kind"]
          label: string | null
          owner_id: string
          owner_kind: Database["public"]["Enums"]["wallet_owner_kind"]
          updated_at: string
        }
        Insert: {
          balance_fcfa?: number
          created_at?: string
          currency?: string
          id?: string
          kind: Database["public"]["Enums"]["wallet_kind"]
          label?: string | null
          owner_id: string
          owner_kind: Database["public"]["Enums"]["wallet_owner_kind"]
          updated_at?: string
        }
        Update: {
          balance_fcfa?: number
          created_at?: string
          currency?: string
          id?: string
          kind?: Database["public"]["Enums"]["wallet_kind"]
          label?: string | null
          owner_id?: string
          owner_kind?: Database["public"]["Enums"]["wallet_owner_kind"]
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      v_wallet_reconciliation: {
        Row: {
          delta: number | null
          kind: Database["public"]["Enums"]["wallet_kind"] | null
          label: string | null
          ledger_balance: number | null
          owner_id: string | null
          owner_kind: Database["public"]["Enums"]["wallet_owner_kind"] | null
          wallet_balance: number | null
          wallet_id: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      agribot_consume: {
        Args: { _limit: number; _subject: string }
        Returns: number
      }
      available_points: { Args: { _user: string }; Returns: number }
      can_access_wallet: {
        Args: { _user: string; _wallet: string }
        Returns: boolean
      }
      coop_contribute: {
        Args: { _amount: number; _coop: string; _note: string }
        Returns: string
      }
      coop_distribute: {
        Args: { _coop: string; _method: string; _note: string; _total: number }
        Returns: string
      }
      coop_member_role: {
        Args: { _coop: string; _user: string }
        Returns: string
      }
      coop_wallet_withdraw: {
        Args: {
          _amount: number
          _coop: string
          _note: string
          _to_user: string
        }
        Returns: string
      }
      equip_is_admin: { Args: never; Returns: boolean }
      increment_job_view: { Args: { _job: string }; Returns: undefined }
      increment_view: { Args: { _id: string; _kind: string }; Returns: number }
      institution_applications: {
        Args: never
        Returns: {
          commune: string
          created_at: string
          department: string
          entity_type: string
          filieres: string[]
          id: string
          legal_name: string
          member_count: number
          region: string
          representative_email: string
          representative_name: string
          representative_phone: string
          reviewed_at: string
          status: string
        }[]
      }
      institution_overview: { Args: never; Returns: Json }
      is_coop_member: {
        Args: { _coop: string; _user: string }
        Returns: boolean
      }
      is_coop_officer: {
        Args: { _coop: string; _user: string }
        Returns: boolean
      }
      is_institution_member: {
        Args: { _institution: string; _user: string }
        Returns: boolean
      }
      is_order_party: {
        Args: { _order: string; _user: string }
        Returns: boolean
      }
      list_focal_points_public: {
        Args: never
        Returns: {
          assigned_producers: number
          cooperative_name: string
          country: string
          full_name: string
          id: string
          phone: string
          region: string
        }[]
      }
      log_order_event: {
        Args: {
          _actor: string
          _actor_role: string
          _kind: string
          _message: string
          _meta: Json
          _order: string
        }
        Returns: undefined
      }
      order_expected_total: { Args: { _order: string }; Returns: number }
      public_platform_stats: { Args: never; Returns: Json }
      refund_order: { Args: { _order_id: string }; Returns: undefined }
      settle_order: { Args: { _order_id: string }; Returns: undefined }
      tontine_contribute: {
        Args: { _amount: number; _tontine: string }
        Returns: undefined
      }
      tontine_payout: { Args: { _tontine: string }; Returns: string }
      wallet_harmonize: { Args: never; Returns: number }
    }
    Enums: {
      agency_approval_status: "pending" | "approved" | "rejected"
      alert_severity: "info" | "warning" | "critical"
      app_role:
        | "customer"
        | "farmer"
        | "cooperative"
        | "admin"
        | "transformer"
        | "transporter"
        | "institution"
      application_status: "pending" | "accepted" | "rejected"
      coop_role: "president" | "treasurer" | "secretary" | "member"
      delivery_service_type: "urban" | "interurban" | "both"
      escrow_status: "held" | "released" | "refunded"
      job_status: "open" | "closed"
      join_status: "pending" | "approved" | "rejected"
      order_status:
        | "pending_payment"
        | "pending"
        | "confirmed"
        | "paid"
        | "preparing"
        | "shipped"
        | "delivered_by_agent"
        | "delivered_confirmed"
        | "settled"
        | "delivered"
        | "cancelled"
        | "refunded"
      payment_method: "momo" | "wallet" | "cod"
      payout_status:
        | "pending"
        | "approved"
        | "processing"
        | "paid"
        | "rejected"
        | "failed"
      point_direction: "earn" | "redeem"
      point_status: "pending" | "available" | "used" | "void"
      role_request_status: "pending" | "approved" | "rejected"
      shipment_status:
        | "open"
        | "accepted"
        | "in_transit"
        | "delivered"
        | "cancelled"
      signature_role: "agent" | "buyer"
      wallet_kind: "sales" | "savings" | "general"
      wallet_owner_kind: "user" | "cooperative" | "platform" | "agency"
      wallet_tx_category:
        | "sale"
        | "purchase"
        | "savings_deposit"
        | "savings_withdraw"
        | "transfer_in"
        | "transfer_out"
        | "topup"
        | "payout"
        | "adjustment"
        | "fee"
        | "commission"
        | "delivery_fee"
        | "refund"
        | "escrow_hold"
        | "escrow_release"
        | "points_redeem"
        | "commission_owed"
        | "commission_refund"
        | "coop_contribution"
        | "coop_distribution"
      wallet_tx_direction: "credit" | "debit"
      wallet_tx_status: "pending" | "completed" | "failed" | "cancelled"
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
      agency_approval_status: ["pending", "approved", "rejected"],
      alert_severity: ["info", "warning", "critical"],
      app_role: [
        "customer",
        "farmer",
        "cooperative",
        "admin",
        "transformer",
        "transporter",
        "institution",
      ],
      application_status: ["pending", "accepted", "rejected"],
      coop_role: ["president", "treasurer", "secretary", "member"],
      delivery_service_type: ["urban", "interurban", "both"],
      escrow_status: ["held", "released", "refunded"],
      job_status: ["open", "closed"],
      join_status: ["pending", "approved", "rejected"],
      order_status: [
        "pending_payment",
        "pending",
        "confirmed",
        "paid",
        "preparing",
        "shipped",
        "delivered_by_agent",
        "delivered_confirmed",
        "settled",
        "delivered",
        "cancelled",
        "refunded",
      ],
      payment_method: ["momo", "wallet", "cod"],
      payout_status: [
        "pending",
        "approved",
        "processing",
        "paid",
        "rejected",
        "failed",
      ],
      point_direction: ["earn", "redeem"],
      point_status: ["pending", "available", "used", "void"],
      role_request_status: ["pending", "approved", "rejected"],
      shipment_status: [
        "open",
        "accepted",
        "in_transit",
        "delivered",
        "cancelled",
      ],
      signature_role: ["agent", "buyer"],
      wallet_kind: ["sales", "savings", "general"],
      wallet_owner_kind: ["user", "cooperative", "platform", "agency"],
      wallet_tx_category: [
        "sale",
        "purchase",
        "savings_deposit",
        "savings_withdraw",
        "transfer_in",
        "transfer_out",
        "topup",
        "payout",
        "adjustment",
        "fee",
        "commission",
        "delivery_fee",
        "refund",
        "escrow_hold",
        "escrow_release",
        "points_redeem",
        "commission_owed",
        "commission_refund",
        "coop_contribution",
        "coop_distribution",
      ],
      wallet_tx_direction: ["credit", "debit"],
      wallet_tx_status: ["pending", "completed", "failed", "cancelled"],
    },
  },
} as const
