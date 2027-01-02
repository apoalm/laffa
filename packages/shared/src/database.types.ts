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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          default_locale: Database["public"]["Enums"]["app_locale"]
          id: boolean
          support_phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          default_locale?: Database["public"]["Enums"]["app_locale"]
          id?: boolean
          support_phone?: string | null
          updated_at?: string
        }
        Update: {
          default_locale?: Database["public"]["Enums"]["app_locale"]
          id?: boolean
          support_phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      banners: {
        Row: {
          badge_ar: string | null
          badge_en: string | null
          button_ar: string | null
          button_en: string | null
          center_id: number | null
          color: Database["public"]["Enums"]["brand_color"]
          coupon_id: number | null
          created_at: string
          ends_at: string | null
          icon: string | null
          id: number
          image_path: string | null
          is_active: boolean
          position: number
          section_id: number | null
          starts_at: string
          store_id: string | null
          subtitle_ar: string | null
          subtitle_en: string | null
          target: Database["public"]["Enums"]["banner_target"]
          title_ar: string
          title_en: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          badge_ar?: string | null
          badge_en?: string | null
          button_ar?: string | null
          button_en?: string | null
          center_id?: number | null
          color: Database["public"]["Enums"]["brand_color"]
          coupon_id?: number | null
          created_at?: string
          ends_at?: string | null
          icon?: string | null
          id?: never
          image_path?: string | null
          is_active?: boolean
          position?: number
          section_id?: number | null
          starts_at?: string
          store_id?: string | null
          subtitle_ar?: string | null
          subtitle_en?: string | null
          target: Database["public"]["Enums"]["banner_target"]
          title_ar: string
          title_en: string
          updated_at?: string
        }
        Update: {
          badge_ar?: string | null
          badge_en?: string | null
          button_ar?: string | null
          button_en?: string | null
          center_id?: number | null
          color?: Database["public"]["Enums"]["brand_color"]
          coupon_id?: number | null
          created_at?: string
          ends_at?: string | null
          icon?: string | null
          id?: never
          image_path?: string | null
          is_active?: boolean
          position?: number
          section_id?: number | null
          starts_at?: string
          store_id?: string | null
          subtitle_ar?: string | null
          subtitle_en?: string | null
          target?: Database["public"]["Enums"]["banner_target"]
          title_ar?: string
          title_en?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "banners_center_id_fkey"
            columns: ["center_id"]
            isOneToOne: false
            referencedRelation: "centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "banners_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "banners_image_path_fkey"
            columns: ["image_path"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["path"]
          },
          {
            foreignKeyName: "banners_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "sections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "banners_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      center_sections: {
        Row: {
          center_id: number
          created_at: string
          section_id: number
        }
        ComputedFields: never
        Insert: {
          center_id: number
          created_at?: string
          section_id: number
        }
        Update: {
          center_id?: number
          created_at?: string
          section_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "center_sections_center_id_fkey"
            columns: ["center_id"]
            isOneToOne: false
            referencedRelation: "centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "center_sections_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "sections"
            referencedColumns: ["id"]
          },
        ]
      }
      centers: {
        Row: {
          created_at: string
          governorate_id: number
          id: number
          max_open_now_jobs: number
          max_open_orders_per_driver: number
          max_order_cents: number
          name_ar: string
          name_en: string
          position: number
          slug: string
          status: Database["public"]["Enums"]["center_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          governorate_id: number
          id?: never
          max_open_now_jobs?: number
          max_open_orders_per_driver?: number
          max_order_cents?: number
          name_ar: string
          name_en: string
          position?: number
          slug?: string
          status?: Database["public"]["Enums"]["center_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          governorate_id?: number
          id?: never
          max_open_now_jobs?: number
          max_open_orders_per_driver?: number
          max_order_cents?: number
          name_ar?: string
          name_en?: string
          position?: number
          slug?: string
          status?: Database["public"]["Enums"]["center_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "centers_governorate_id_fkey"
            columns: ["governorate_id"]
            isOneToOne: false
            referencedRelation: "governorates"
            referencedColumns: ["id"]
          },
        ]
      }
      commission_statements: {
        Row: {
          commission_bps: number
          commission_cents: number
          created_at: string
          id: number
          month: string
          orders_count: number
          sales_cents: number
          store_id: string
        }
        ComputedFields: never
        Insert: {
          commission_bps: number
          commission_cents: number
          created_at?: string
          id?: never
          month: string
          orders_count: number
          sales_cents: number
          store_id: string
        }
        Update: {
          commission_bps?: number
          commission_cents?: number
          created_at?: string
          id?: never
          month?: string
          orders_count?: number
          sales_cents?: number
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "commission_statements_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      complaint_photos: {
        Row: {
          complaint_id: string
          created_at: string
          photo_path: string
        }
        ComputedFields: never
        Insert: {
          complaint_id: string
          created_at?: string
          photo_path: string
        }
        Update: {
          complaint_id?: string
          created_at?: string
          photo_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "complaint_photos_complaint_id_fkey"
            columns: ["complaint_id"]
            isOneToOne: false
            referencedRelation: "complaints"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "complaint_photos_photo_path_fkey"
            columns: ["photo_path"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["path"]
          },
        ]
      }
      complaints: {
        Row: {
          created_at: string
          description: string
          id: string
          kind: Database["public"]["Enums"]["complaint_kind"]
          order_id: string | null
          reporter_id: string
          resolution: string | null
          resolved_at: string | null
          resolved_by: string | null
          service_request_id: string | null
          status: Database["public"]["Enums"]["complaint_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          kind: Database["public"]["Enums"]["complaint_kind"]
          order_id?: string | null
          reporter_id: string
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          service_request_id?: string | null
          status?: Database["public"]["Enums"]["complaint_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          kind?: Database["public"]["Enums"]["complaint_kind"]
          order_id?: string | null
          reporter_id?: string
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          service_request_id?: string | null
          status?: Database["public"]["Enums"]["complaint_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "complaints_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "complaints_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "complaints_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "complaints_service_request_id_fkey"
            columns: ["service_request_id"]
            isOneToOne: false
            referencedRelation: "service_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      coupon_redemptions: {
        Row: {
          coupon_id: number
          created_at: string
          customer_id: string
          id: number
          order_id: string
          released_at: string | null
        }
        ComputedFields: never
        Insert: {
          coupon_id: number
          created_at?: string
          customer_id: string
          id?: never
          order_id: string
          released_at?: string | null
        }
        Update: {
          coupon_id?: number
          created_at?: string
          customer_id?: string
          id?: never
          order_id?: string
          released_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coupon_redemptions_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupon_redemptions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupon_redemptions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      coupons: {
        Row: {
          amount_cents: number | null
          center_id: number | null
          code: string
          created_at: string
          discount_type: Database["public"]["Enums"]["discount_type"]
          ends_at: string | null
          first_order_only: boolean
          id: number
          is_active: boolean
          max_discount_cents: number | null
          max_uses: number | null
          max_uses_per_customer: number
          min_order_cents: number
          percent: number | null
          section_id: number | null
          starts_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number | null
          center_id?: number | null
          code: string
          created_at?: string
          discount_type: Database["public"]["Enums"]["discount_type"]
          ends_at?: string | null
          first_order_only?: boolean
          id?: never
          is_active?: boolean
          max_discount_cents?: number | null
          max_uses?: number | null
          max_uses_per_customer?: number
          min_order_cents?: number
          percent?: number | null
          section_id?: number | null
          starts_at?: string
          updated_at?: string
        }
        Update: {
          amount_cents?: number | null
          center_id?: number | null
          code?: string
          created_at?: string
          discount_type?: Database["public"]["Enums"]["discount_type"]
          ends_at?: string | null
          first_order_only?: boolean
          id?: never
          is_active?: boolean
          max_discount_cents?: number | null
          max_uses?: number | null
          max_uses_per_customer?: number
          min_order_cents?: number
          percent?: number | null
          section_id?: number | null
          starts_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "coupons_center_id_fkey"
            columns: ["center_id"]
            isOneToOne: false
            referencedRelation: "centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupons_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "sections"
            referencedColumns: ["id"]
          },
        ]
      }
      craftsman_reviews: {
        Row: {
          comment: string | null
          craftsman_id: string
          created_at: string
          is_hidden: boolean
          replied_at: string | null
          reply: string | null
          request_id: string
          reviewer_name: string
          stars: number
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          craftsman_id: string
          created_at?: string
          is_hidden?: boolean
          replied_at?: string | null
          reply?: string | null
          request_id: string
          reviewer_name: string
          stars: number
        }
        Update: {
          comment?: string | null
          craftsman_id?: string
          created_at?: string
          is_hidden?: boolean
          replied_at?: string | null
          reply?: string | null
          request_id?: string
          reviewer_name?: string
          stars?: number
        }
        Relationships: [
          {
            foreignKeyName: "craftsman_reviews_craftsman_id_fkey"
            columns: ["craftsman_id"]
            isOneToOne: false
            referencedRelation: "craftsmen"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "craftsman_reviews_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "service_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      craftsman_subscriptions: {
        Row: {
          craftsman_id: string
          created_at: string
          ends_at: string
          renews: boolean
          status: Database["public"]["Enums"]["subscription_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          craftsman_id: string
          created_at?: string
          ends_at: string
          renews?: boolean
          status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
        }
        Update: {
          craftsman_id?: string
          created_at?: string
          ends_at?: string
          renews?: boolean
          status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "craftsman_subscriptions_craftsman_id_fkey"
            columns: ["craftsman_id"]
            isOneToOne: true
            referencedRelation: "craftsmen"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      craftsman_trades: {
        Row: {
          craftsman_id: string
          created_at: string
          trade_id: number
        }
        ComputedFields: never
        Insert: {
          craftsman_id: string
          created_at?: string
          trade_id: number
        }
        Update: {
          craftsman_id?: string
          created_at?: string
          trade_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "craftsman_trades_craftsman_id_fkey"
            columns: ["craftsman_id"]
            isOneToOne: false
            referencedRelation: "craftsmen"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "craftsman_trades_trade_id_fkey"
            columns: ["trade_id"]
            isOneToOne: false
            referencedRelation: "trades"
            referencedColumns: ["id"]
          },
        ]
      }
      craftsmen: {
        Row: {
          center_id: number
          completed_jobs: number
          created_at: string
          is_available: boolean
          photo_path: string | null
          profile_id: string
          rating_avg: number | null
          rating_count: number
          rating_sum: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          center_id: number
          completed_jobs?: number
          created_at?: string
          is_available?: boolean
          photo_path?: string | null
          profile_id: string
          rating_avg?: never
          rating_count?: number
          rating_sum?: number
          updated_at?: string
        }
        Update: {
          center_id?: number
          completed_jobs?: number
          created_at?: string
          is_available?: boolean
          photo_path?: string | null
          profile_id?: string
          rating_avg?: never
          rating_count?: number
          rating_sum?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "craftsmen_center_id_fkey"
            columns: ["center_id"]
            isOneToOne: false
            referencedRelation: "centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "craftsmen_photo_path_fkey"
            columns: ["photo_path"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["path"]
          },
          {
            foreignKeyName: "craftsmen_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_addresses: {
        Row: {
          created_at: string
          customer_id: string
          floor: string | null
          id: string
          label: string
          landmark: string | null
          latitude: number | null
          longitude: number | null
          phone: string
          street: string
          updated_at: string
          zone_id: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id?: string
          floor?: string | null
          id?: string
          label: string
          landmark?: string | null
          latitude?: number | null
          longitude?: number | null
          phone: string
          street: string
          updated_at?: string
          zone_id: number
        }
        Update: {
          created_at?: string
          customer_id?: string
          floor?: string | null
          id?: string
          label?: string
          landmark?: string | null
          latitude?: number | null
          longitude?: number | null
          phone?: string
          street?: string
          updated_at?: string
          zone_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "customer_addresses_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_addresses_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "zones"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_reviews: {
        Row: {
          comment: string | null
          created_at: string
          driver_id: string
          order_id: string
          stars: number
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          driver_id: string
          order_id: string
          stars: number
        }
        Update: {
          comment?: string | null
          created_at?: string
          driver_id?: string
          order_id?: string
          stars?: number
        }
        Relationships: [
          {
            foreignKeyName: "driver_reviews_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "driver_reviews_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      drivers: {
        Row: {
          center_id: number
          created_at: string
          free_until: string | null
          is_available: boolean
          profile_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          center_id: number
          created_at?: string
          free_until?: string | null
          is_available?: boolean
          profile_id: string
          updated_at?: string
        }
        Update: {
          center_id?: number
          created_at?: string
          free_until?: string | null
          is_available?: boolean
          profile_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "drivers_center_id_fkey"
            columns: ["center_id"]
            isOneToOne: false
            referencedRelation: "centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drivers_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      governorates: {
        Row: {
          created_at: string
          id: number
          name_ar: string
          name_en: string
          position: number
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          name_ar: string
          name_en: string
          position?: number
          slug?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: never
          name_ar?: string
          name_en?: string
          position?: number
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      media: {
        Row: {
          content_type: string
          created_at: string
          is_private: boolean
          kind: Database["public"]["Enums"]["media_kind"]
          owner_id: string
          path: string
          size_bytes: number
          uploaded_at: string | null
        }
        ComputedFields: never
        Insert: {
          content_type: string
          created_at?: string
          is_private?: never
          kind: Database["public"]["Enums"]["media_kind"]
          owner_id: string
          path: string
          size_bytes: number
          uploaded_at?: string | null
        }
        Update: {
          content_type?: string
          created_at?: string
          is_private?: never
          kind?: Database["public"]["Enums"]["media_kind"]
          owner_id?: string
          path?: string
          size_bytes?: number
          uploaded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "media_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          details: NonNullable<Json>
          id: number
          kind: string
          profile_id: string
          read_at: string | null
          subject_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: NonNullable<Json>
          id?: never
          kind: string
          profile_id: string
          read_at?: string | null
          subject_id?: string | null
        }
        Update: {
          created_at?: string
          details?: NonNullable<Json>
          id?: never
          kind?: string
          profile_id?: string
          read_at?: string | null
          subject_id?: string | null
        }
        Relationships: []
      }
      offers: {
        Row: {
          amount_cents: number | null
          category_id: string | null
          created_at: string
          daily_from: string | null
          daily_to: string | null
          discount_type: Database["public"]["Enums"]["discount_type"]
          ends_at: string
          id: string
          is_active: boolean
          min_order_cents: number | null
          percent: number | null
          product_id: string | null
          starts_at: string
          stopped_at: string | null
          store_id: string
          target: Database["public"]["Enums"]["offer_target"]
          updated_at: string
          weekdays: number[] | null
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number | null
          category_id?: string | null
          created_at?: string
          daily_from?: string | null
          daily_to?: string | null
          discount_type: Database["public"]["Enums"]["discount_type"]
          ends_at: string
          id?: string
          is_active?: boolean
          min_order_cents?: number | null
          percent?: number | null
          product_id?: string | null
          starts_at: string
          stopped_at?: string | null
          store_id: string
          target: Database["public"]["Enums"]["offer_target"]
          updated_at?: string
          weekdays?: number[] | null
        }
        Update: {
          amount_cents?: number | null
          category_id?: string | null
          created_at?: string
          daily_from?: string | null
          daily_to?: string | null
          discount_type?: Database["public"]["Enums"]["discount_type"]
          ends_at?: string
          id?: string
          is_active?: boolean
          min_order_cents?: number | null
          percent?: number | null
          product_id?: string | null
          starts_at?: string
          stopped_at?: string | null
          store_id?: string
          target?: Database["public"]["Enums"]["offer_target"]
          updated_at?: string
          weekdays?: number[] | null
        }
        Relationships: [
          {
            foreignKeyName: "offers_category_id_store_id_fkey"
            columns: ["category_id", "store_id"]
            isOneToOne: false
            referencedRelation: "store_categories"
            referencedColumns: ["id", "store_id"]
          },
          {
            foreignKeyName: "offers_product_id_store_id_fkey"
            columns: ["product_id", "store_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id", "store_id"]
          },
          {
            foreignKeyName: "offers_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      order_cancel_reasons: {
        Row: {
          created_at: string
          order_id: string
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          order_id: string
          reason: string
        }
        Update: {
          created_at?: string
          order_id?: string
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_cancel_reasons_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_contacts: {
        Row: {
          address_label: string
          created_at: string
          floor: string | null
          landmark: string | null
          latitude: number | null
          longitude: number | null
          order_id: string
          phone: string
          street: string
        }
        ComputedFields: never
        Insert: {
          address_label: string
          created_at?: string
          floor?: string | null
          landmark?: string | null
          latitude?: number | null
          longitude?: number | null
          order_id: string
          phone: string
          street: string
        }
        Update: {
          address_label?: string
          created_at?: string
          floor?: string | null
          landmark?: string | null
          latitude?: number | null
          longitude?: number | null
          order_id?: string
          phone?: string
          street?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_contacts_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          created_at: string
          grams: number | null
          id: number
          line_total_cents: number
          name: string
          name_en: string | null
          offer_id: string | null
          options: NonNullable<Json>
          order_id: string
          pieces: number | null
          position: number
          prescription_path: string | null
          product_id: string | null
          sale_unit: Database["public"]["Enums"]["sale_unit"]
          unit_original_cents: number
          unit_price_cents: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          grams?: number | null
          id?: never
          line_total_cents: number
          name: string
          name_en?: string | null
          offer_id?: string | null
          options?: NonNullable<Json>
          order_id: string
          pieces?: number | null
          position?: number
          prescription_path?: string | null
          product_id?: string | null
          sale_unit: Database["public"]["Enums"]["sale_unit"]
          unit_original_cents: number
          unit_price_cents: number
        }
        Update: {
          created_at?: string
          grams?: number | null
          id?: never
          line_total_cents?: number
          name?: string
          name_en?: string | null
          offer_id?: string | null
          options?: NonNullable<Json>
          order_id?: string
          pieces?: number | null
          position?: number
          prescription_path?: string | null
          product_id?: string | null
          sale_unit?: Database["public"]["Enums"]["sale_unit"]
          unit_original_cents?: number
          unit_price_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_prescription_path_fkey"
            columns: ["prescription_path"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["path"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      order_offers: {
        Row: {
          center_id: number
          collect_cents: number
          created_at: string
          earn_cents: number
          order_id: string
          pay_store_cents: number
          prep_minutes: number
          ready_at: string
          store_name: string
          store_name_en: string | null
          store_zone_ar: string
          store_zone_en: string
          zone_ar: string
          zone_en: string
        }
        ComputedFields: never
        Insert: {
          center_id: number
          collect_cents: number
          created_at?: string
          earn_cents: number
          order_id: string
          pay_store_cents: number
          prep_minutes: number
          ready_at: string
          store_name: string
          store_name_en?: string | null
          store_zone_ar: string
          store_zone_en: string
          zone_ar: string
          zone_en: string
        }
        Update: {
          center_id?: number
          collect_cents?: number
          created_at?: string
          earn_cents?: number
          order_id?: string
          pay_store_cents?: number
          prep_minutes?: number
          ready_at?: string
          store_name?: string
          store_name_en?: string | null
          store_zone_ar?: string
          store_zone_en?: string
          zone_ar?: string
          zone_en?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_offers_center_id_fkey"
            columns: ["center_id"]
            isOneToOne: false
            referencedRelation: "centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_offers_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_payments: {
        Row: {
          cash_due_cents: number
          coupon_discount_cents: number
          coupon_id: number | null
          created_at: string
          gross_cents: number
          order_id: string
          wallet_cents: number
        }
        ComputedFields: never
        Insert: {
          cash_due_cents: number
          coupon_discount_cents?: number
          coupon_id?: number | null
          created_at?: string
          gross_cents: number
          order_id: string
          wallet_cents?: number
        }
        Update: {
          cash_due_cents?: number
          coupon_discount_cents?: number
          coupon_id?: number | null
          created_at?: string
          gross_cents?: number
          order_id?: string
          wallet_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_payments_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_private_notes: {
        Row: {
          created_at: string
          note: string
          order_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          note: string
          order_id: string
        }
        Update: {
          created_at?: string
          note?: string
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_private_notes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_history: {
        Row: {
          actor_id: string | null
          created_at: string
          driver_id: string | null
          from_status: Database["public"]["Enums"]["order_status"] | null
          id: number
          order_id: string
          reason: string | null
          to_status: Database["public"]["Enums"]["order_status"]
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          driver_id?: string | null
          from_status?: Database["public"]["Enums"]["order_status"] | null
          id?: never
          order_id: string
          reason?: string | null
          to_status: Database["public"]["Enums"]["order_status"]
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          driver_id?: string | null
          from_status?: Database["public"]["Enums"]["order_status"] | null
          id?: never
          order_id?: string
          reason?: string | null
          to_status?: Database["public"]["Enums"]["order_status"]
        }
        Relationships: [
          {
            foreignKeyName: "order_status_history_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_status_history_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          accepted_at: string | null
          center_id: number
          created_at: string
          customer_id: string
          customer_name: string
          delivered_at: string | null
          delivery_fee_cents: number
          delivery_minutes: number | null
          driver_id: string | null
          driver_name: string | null
          driver_phone: string | null
          failure: Database["public"]["Enums"]["delivery_failure"] | null
          has_prescription: boolean
          id: string
          is_returnable: boolean
          items_discount_cents: number
          items_original_cents: number
          items_total_cents: number
          note: string | null
          number: number
          offer_discount_cents: number
          offer_id: string | null
          prep_minutes: number | null
          request_id: string | null
          returned_at: string | null
          status: Database["public"]["Enums"]["order_status"]
          status_reason: string | null
          store_address: string
          store_id: string
          store_name: string
          store_name_en: string | null
          store_phone: string
          updated_at: string
          zone_id: number
          zone_name_ar: string
          zone_name_en: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          center_id: number
          created_at?: string
          customer_id: string
          customer_name: string
          delivered_at?: string | null
          delivery_fee_cents: number
          delivery_minutes?: number | null
          driver_id?: string | null
          driver_name?: string | null
          driver_phone?: string | null
          failure?: Database["public"]["Enums"]["delivery_failure"] | null
          has_prescription?: boolean
          id?: string
          is_returnable: boolean
          items_discount_cents?: number
          items_original_cents: number
          items_total_cents: number
          note?: string | null
          number?: number
          offer_discount_cents?: number
          offer_id?: string | null
          prep_minutes?: number | null
          request_id?: string | null
          returned_at?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          status_reason?: string | null
          store_address: string
          store_id: string
          store_name: string
          store_name_en?: string | null
          store_phone: string
          updated_at?: string
          zone_id: number
          zone_name_ar: string
          zone_name_en: string
        }
        Update: {
          accepted_at?: string | null
          center_id?: number
          created_at?: string
          customer_id?: string
          customer_name?: string
          delivered_at?: string | null
          delivery_fee_cents?: number
          delivery_minutes?: number | null
          driver_id?: string | null
          driver_name?: string | null
          driver_phone?: string | null
          failure?: Database["public"]["Enums"]["delivery_failure"] | null
          has_prescription?: boolean
          id?: string
          is_returnable?: boolean
          items_discount_cents?: number
          items_original_cents?: number
          items_total_cents?: number
          note?: string | null
          number?: number
          offer_discount_cents?: number
          offer_id?: string | null
          prep_minutes?: number | null
          request_id?: string | null
          returned_at?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          status_reason?: string | null
          store_address?: string
          store_id?: string
          store_name?: string
          store_name_en?: string | null
          store_phone?: string
          updated_at?: string
          zone_id?: number
          zone_name_ar?: string
          zone_name_en?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_center_id_fkey"
            columns: ["center_id"]
            isOneToOne: false
            referencedRelation: "centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_zone_id_center_id_fkey"
            columns: ["zone_id", "center_id"]
            isOneToOne: false
            referencedRelation: "zones"
            referencedColumns: ["id", "center_id"]
          },
        ]
      }
      partner_applications: {
        Row: {
          id_card_back_path: string | null
          id_card_front_path: string | null
          profile_id: string
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          selfie_path: string | null
          submitted_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id_card_back_path?: string | null
          id_card_front_path?: string | null
          profile_id: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          selfie_path?: string | null
          submitted_at?: string
          updated_at?: string
        }
        Update: {
          id_card_back_path?: string | null
          id_card_front_path?: string | null
          profile_id?: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          selfie_path?: string | null
          submitted_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_applications_id_card_back_path_fkey"
            columns: ["id_card_back_path"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["path"]
          },
          {
            foreignKeyName: "partner_applications_id_card_front_path_fkey"
            columns: ["id_card_front_path"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["path"]
          },
          {
            foreignKeyName: "partner_applications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_applications_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_applications_selfie_path_fkey"
            columns: ["selfie_path"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["path"]
          },
        ]
      }
      platform_settings: {
        Row: {
          complaint_hours: number
          craftsman_accept_minutes: number
          default_commission_bps: number
          driver_accept_minutes: number
          driver_fee_cents: number
          failed_orders_alert: number
          free_months: number
          id: boolean
          instapay_address: string | null
          merchant_response_minutes: number
          quote_minutes: number
          review_days: number
          subscription_cents: number | null
          updated_at: string
          vodafone_cash_number: string | null
        }
        ComputedFields: never
        Insert: {
          complaint_hours?: number
          craftsman_accept_minutes?: number
          default_commission_bps?: number
          driver_accept_minutes?: number
          driver_fee_cents?: number
          failed_orders_alert?: number
          free_months?: number
          id?: boolean
          instapay_address?: string | null
          merchant_response_minutes?: number
          quote_minutes?: number
          review_days?: number
          subscription_cents?: number | null
          updated_at?: string
          vodafone_cash_number?: string | null
        }
        Update: {
          complaint_hours?: number
          craftsman_accept_minutes?: number
          default_commission_bps?: number
          driver_accept_minutes?: number
          driver_fee_cents?: number
          failed_orders_alert?: number
          free_months?: number
          id?: boolean
          instapay_address?: string | null
          merchant_response_minutes?: number
          quote_minutes?: number
          review_days?: number
          subscription_cents?: number | null
          updated_at?: string
          vodafone_cash_number?: string | null
        }
        Relationships: []
      }
      prescription_blocked_messages: {
        Row: {
          author: Database["public"]["Enums"]["chat_author"]
          body: string
          created_at: string
          id: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          author: Database["public"]["Enums"]["chat_author"]
          body: string
          created_at?: string
          id: string
          request_id: string
        }
        Update: {
          author?: Database["public"]["Enums"]["chat_author"]
          body?: string
          created_at?: string
          id?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prescription_blocked_messages_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "prescription_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      prescription_images: {
        Row: {
          created_at: string
          image_path: string
          position: number
          request_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          image_path: string
          position?: number
          request_id: string
        }
        Update: {
          created_at?: string
          image_path?: string
          position?: number
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prescription_images_image_path_fkey"
            columns: ["image_path"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["path"]
          },
          {
            foreignKeyName: "prescription_images_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "prescription_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      prescription_messages: {
        Row: {
          author: Database["public"]["Enums"]["chat_author"]
          body: string | null
          created_at: string
          id: string
          photo_path: string | null
          request_id: string
        }
        ComputedFields: never
        Insert: {
          author: Database["public"]["Enums"]["chat_author"]
          body?: string | null
          created_at?: string
          id: string
          photo_path?: string | null
          request_id: string
        }
        Update: {
          author?: Database["public"]["Enums"]["chat_author"]
          body?: string | null
          created_at?: string
          id?: string
          photo_path?: string | null
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prescription_messages_photo_path_fkey"
            columns: ["photo_path"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["path"]
          },
          {
            foreignKeyName: "prescription_messages_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "prescription_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      prescription_past_quotes: {
        Row: {
          created_at: string
          items: NonNullable<Json>
          note: string | null
          prep_minutes: number
          quoted_at: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          items: NonNullable<Json>
          note?: string | null
          prep_minutes: number
          quoted_at: string
          request_id: string
        }
        Update: {
          created_at?: string
          items?: NonNullable<Json>
          note?: string | null
          prep_minutes?: number
          quoted_at?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prescription_past_quotes_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "prescription_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      prescription_quote_items: {
        Row: {
          created_at: string
          id: number
          is_available: boolean
          name: string
          pieces: number
          position: number
          request_id: string
          unit_price_cents: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          is_available?: boolean
          name: string
          pieces: number
          position?: number
          request_id: string
          unit_price_cents?: number | null
        }
        Update: {
          created_at?: string
          id?: never
          is_available?: boolean
          name?: string
          pieces?: number
          position?: number
          request_id?: string
          unit_price_cents?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "prescription_quote_items_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "prescription_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      prescription_requests: {
        Row: {
          address_id: string | null
          closed_at: string | null
          closes_at: string | null
          created_at: string
          customer_id: string
          customer_name: string
          customer_note: string | null
          customer_unread: number
          delivery_fee_cents: number
          expires_at: string | null
          first_reply_at: string | null
          id: string
          last_message_at: string
          number: number
          order_id: string | null
          pharmacist_note: string | null
          pharmacy_unread: number
          prep_minutes: number | null
          quoted_at: string | null
          request_id: string | null
          status: Database["public"]["Enums"]["prescription_status"]
          status_reason: string | null
          store_id: string
          store_name: string
          store_name_en: string | null
          updated_at: string
          waiting_since: string | null
          zone_id: number
          zone_name_ar: string
          zone_name_en: string
        }
        ComputedFields: never
        Insert: {
          address_id?: string | null
          closed_at?: string | null
          closes_at?: string | null
          created_at?: string
          customer_id: string
          customer_name: string
          customer_note?: string | null
          customer_unread?: number
          delivery_fee_cents: number
          expires_at?: string | null
          first_reply_at?: string | null
          id?: string
          last_message_at?: string
          number?: number
          order_id?: string | null
          pharmacist_note?: string | null
          pharmacy_unread?: number
          prep_minutes?: number | null
          quoted_at?: string | null
          request_id?: string | null
          status?: Database["public"]["Enums"]["prescription_status"]
          status_reason?: string | null
          store_id: string
          store_name: string
          store_name_en?: string | null
          updated_at?: string
          waiting_since?: string | null
          zone_id: number
          zone_name_ar: string
          zone_name_en: string
        }
        Update: {
          address_id?: string | null
          closed_at?: string | null
          closes_at?: string | null
          created_at?: string
          customer_id?: string
          customer_name?: string
          customer_note?: string | null
          customer_unread?: number
          delivery_fee_cents?: number
          expires_at?: string | null
          first_reply_at?: string | null
          id?: string
          last_message_at?: string
          number?: number
          order_id?: string | null
          pharmacist_note?: string | null
          pharmacy_unread?: number
          prep_minutes?: number | null
          quoted_at?: string | null
          request_id?: string | null
          status?: Database["public"]["Enums"]["prescription_status"]
          status_reason?: string | null
          store_id?: string
          store_name?: string
          store_name_en?: string | null
          updated_at?: string
          waiting_since?: string | null
          zone_id?: number
          zone_name_ar?: string
          zone_name_en?: string
        }
        Relationships: [
          {
            foreignKeyName: "prescription_requests_address_id_fkey"
            columns: ["address_id"]
            isOneToOne: false
            referencedRelation: "customer_addresses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prescription_requests_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prescription_requests_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prescription_requests_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prescription_requests_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "zones"
            referencedColumns: ["id"]
          },
        ]
      }
      product_option_groups: {
        Row: {
          created_at: string
          id: string
          max_select: number
          min_select: number
          name: string
          name_en: string | null
          position: number
          product_id: string
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          max_select?: number
          min_select?: number
          name: string
          name_en?: string | null
          position?: number
          product_id: string
          store_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          max_select?: number
          min_select?: number
          name?: string
          name_en?: string | null
          position?: number
          product_id?: string
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_option_groups_product_id_store_id_fkey"
            columns: ["product_id", "store_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id", "store_id"]
          },
        ]
      }
      product_options: {
        Row: {
          created_at: string
          group_id: string
          id: string
          is_available: boolean
          name: string
          name_en: string | null
          position: number
          price_cents: number
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          is_available?: boolean
          name: string
          name_en?: string | null
          position?: number
          price_cents?: number
          store_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          is_available?: boolean
          name?: string
          name_en?: string | null
          position?: number
          price_cents?: number
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_options_group_id_store_id_fkey"
            columns: ["group_id", "store_id"]
            isOneToOne: false
            referencedRelation: "product_option_groups"
            referencedColumns: ["id", "store_id"]
          },
        ]
      }
      products: {
        Row: {
          category_id: string
          created_at: string
          description: string | null
          id: string
          image_path: string | null
          is_available: boolean
          name: string
          name_en: string | null
          position: number
          price_cents: number
          requires_prescription: boolean
          sale_unit: Database["public"]["Enums"]["sale_unit"]
          search_text: string
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          description?: string | null
          id?: string
          image_path?: string | null
          is_available?: boolean
          name: string
          name_en?: string | null
          position?: number
          price_cents: number
          requires_prescription?: boolean
          sale_unit?: Database["public"]["Enums"]["sale_unit"]
          search_text?: never
          store_id: string
          updated_at?: string
        }
        Update: {
          category_id?: string
          created_at?: string
          description?: string | null
          id?: string
          image_path?: string | null
          is_available?: boolean
          name?: string
          name_en?: string | null
          position?: number
          price_cents?: number
          requires_prescription?: boolean
          sale_unit?: Database["public"]["Enums"]["sale_unit"]
          search_text?: never
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_store_id_fkey"
            columns: ["category_id", "store_id"]
            isOneToOne: false
            referencedRelation: "store_categories"
            referencedColumns: ["id", "store_id"]
          },
          {
            foreignKeyName: "products_image_path_fkey"
            columns: ["image_path"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["path"]
          },
          {
            foreignKeyName: "products_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          deleted_at: string | null
          full_name: string | null
          id: string
          invite_code: string
          invited_by: string | null
          locale: Database["public"]["Enums"]["app_locale"] | null
          phone: string | null
          role: Database["public"]["Enums"]["app_role"]
          status: Database["public"]["Enums"]["account_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          full_name?: string | null
          id: string
          invite_code: string
          invited_by?: string | null
          locale?: Database["public"]["Enums"]["app_locale"] | null
          phone?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          status?: Database["public"]["Enums"]["account_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          full_name?: string | null
          id?: string
          invite_code?: string
          invited_by?: string | null
          locale?: Database["public"]["Enums"]["app_locale"] | null
          phone?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          status?: Database["public"]["Enums"]["account_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_grants: {
        Row: {
          achievement: string
          amount_cents: number
          created_at: string
          customer_id: string
          id: number
          order_id: string
          rule_id: number
        }
        ComputedFields: never
        Insert: {
          achievement: string
          amount_cents: number
          created_at?: string
          customer_id: string
          id?: never
          order_id: string
          rule_id: number
        }
        Update: {
          achievement?: string
          amount_cents?: number
          created_at?: string
          customer_id?: string
          id?: never
          order_id?: string
          rule_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "reward_grants_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_grants_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_grants_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "reward_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_rules: {
        Row: {
          created_at: string
          ends_at: string | null
          id: number
          is_active: boolean
          kind: Database["public"]["Enums"]["reward_kind"]
          min_order_cents: number
          monthly_limit: number | null
          orders_count: number
          reward_cents: number
          starts_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_at?: string | null
          id?: never
          is_active?: boolean
          kind: Database["public"]["Enums"]["reward_kind"]
          min_order_cents: number
          monthly_limit?: number | null
          orders_count: number
          reward_cents: number
          starts_at?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          ends_at?: string | null
          id?: never
          is_active?: boolean
          kind?: Database["public"]["Enums"]["reward_kind"]
          min_order_cents?: number
          monthly_limit?: number | null
          orders_count?: number
          reward_cents?: number
          starts_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      sections: {
        Row: {
          allows_prescription: boolean
          color: Database["public"]["Enums"]["brand_color"]
          created_at: string
          icon: string
          id: number
          image_path: string | null
          is_active: boolean
          is_returnable: boolean | null
          kind: Database["public"]["Enums"]["section_kind"]
          name_ar: string
          name_en: string
          position: number
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allows_prescription?: boolean
          color: Database["public"]["Enums"]["brand_color"]
          created_at?: string
          icon: string
          id?: never
          image_path?: string | null
          is_active?: boolean
          is_returnable?: boolean | null
          kind: Database["public"]["Enums"]["section_kind"]
          name_ar: string
          name_en: string
          position?: number
          slug?: string
          updated_at?: string
        }
        Update: {
          allows_prescription?: boolean
          color?: Database["public"]["Enums"]["brand_color"]
          created_at?: string
          icon?: string
          id?: never
          image_path?: string | null
          is_active?: boolean
          is_returnable?: boolean | null
          kind?: Database["public"]["Enums"]["section_kind"]
          name_ar?: string
          name_en?: string
          position?: number
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sections_image_path_fkey"
            columns: ["image_path"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["path"]
          },
        ]
      }
      service_cancel_reasons: {
        Row: {
          created_at: string
          reason: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          reason: string
          request_id: string
        }
        Update: {
          created_at?: string
          reason?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_cancel_reasons_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "service_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      service_quotes: {
        Row: {
          created_at: string
          id: number
          note: string
          quote_cents: number
          request_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          note: string
          quote_cents: number
          request_id: string
        }
        Update: {
          created_at?: string
          id?: never
          note?: string
          quote_cents?: number
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_quotes_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "service_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      service_request_contacts: {
        Row: {
          address_label: string
          created_at: string
          customer_name: string
          floor: string | null
          landmark: string | null
          latitude: number | null
          longitude: number | null
          phone: string
          request_id: string
          street: string
        }
        ComputedFields: never
        Insert: {
          address_label: string
          created_at?: string
          customer_name: string
          floor?: string | null
          landmark?: string | null
          latitude?: number | null
          longitude?: number | null
          phone: string
          request_id: string
          street: string
        }
        Update: {
          address_label?: string
          created_at?: string
          customer_name?: string
          floor?: string | null
          landmark?: string | null
          latitude?: number | null
          longitude?: number | null
          phone?: string
          request_id?: string
          street?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_request_contacts_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "service_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      service_request_offers: {
        Row: {
          center_id: number
          created_at: string
          description: string
          expires_at: string | null
          request_id: string
          scheduled_on: string | null
          scheduled_period: Database["public"]["Enums"]["day_period"] | null
          timing: Database["public"]["Enums"]["service_timing"]
          trade_id: number
          zone_ar: string
          zone_en: string
        }
        ComputedFields: never
        Insert: {
          center_id: number
          created_at?: string
          description: string
          expires_at?: string | null
          request_id: string
          scheduled_on?: string | null
          scheduled_period?: Database["public"]["Enums"]["day_period"] | null
          timing: Database["public"]["Enums"]["service_timing"]
          trade_id: number
          zone_ar: string
          zone_en: string
        }
        Update: {
          center_id?: number
          created_at?: string
          description?: string
          expires_at?: string | null
          request_id?: string
          scheduled_on?: string | null
          scheduled_period?: Database["public"]["Enums"]["day_period"] | null
          timing?: Database["public"]["Enums"]["service_timing"]
          trade_id?: number
          zone_ar?: string
          zone_en?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_request_offers_center_id_fkey"
            columns: ["center_id"]
            isOneToOne: false
            referencedRelation: "centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_request_offers_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "service_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_request_offers_trade_id_fkey"
            columns: ["trade_id"]
            isOneToOne: false
            referencedRelation: "trades"
            referencedColumns: ["id"]
          },
        ]
      }
      service_request_photos: {
        Row: {
          created_at: string
          photo_path: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          photo_path: string
          request_id: string
        }
        Update: {
          created_at?: string
          photo_path?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_request_photos_photo_path_fkey"
            columns: ["photo_path"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["path"]
          },
          {
            foreignKeyName: "service_request_photos_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "service_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      service_request_status_history: {
        Row: {
          actor_id: string | null
          craftsman_id: string | null
          created_at: string
          from_status: Database["public"]["Enums"]["service_status"] | null
          id: number
          reason: string | null
          request_id: string
          to_status: Database["public"]["Enums"]["service_status"]
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          craftsman_id?: string | null
          created_at?: string
          from_status?: Database["public"]["Enums"]["service_status"] | null
          id?: never
          reason?: string | null
          request_id: string
          to_status: Database["public"]["Enums"]["service_status"]
        }
        Update: {
          actor_id?: string | null
          craftsman_id?: string | null
          created_at?: string
          from_status?: Database["public"]["Enums"]["service_status"] | null
          id?: never
          reason?: string | null
          request_id?: string
          to_status?: Database["public"]["Enums"]["service_status"]
        }
        Relationships: [
          {
            foreignKeyName: "service_request_status_history_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_request_status_history_craftsman_id_fkey"
            columns: ["craftsman_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_request_status_history_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "service_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      service_requests: {
        Row: {
          accepted_at: string | null
          attempt_id: string | null
          cancelled_from: Database["public"]["Enums"]["service_status"] | null
          center_id: number
          closed_at: string | null
          completed_at: string | null
          craftsman_id: string | null
          craftsman_name: string | null
          craftsman_phone: string | null
          created_at: string
          customer_id: string
          description: string
          id: string
          number: number
          quote_cents: number | null
          quote_note: string | null
          quoted_at: string | null
          scheduled_on: string | null
          scheduled_period: Database["public"]["Enums"]["day_period"] | null
          status: Database["public"]["Enums"]["service_status"]
          status_reason: string | null
          timing: Database["public"]["Enums"]["service_timing"]
          trade_id: number
          trade_name_ar: string
          trade_name_en: string
          updated_at: string
          zone_id: number
          zone_name_ar: string
          zone_name_en: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          attempt_id?: string | null
          cancelled_from?: Database["public"]["Enums"]["service_status"] | null
          center_id: number
          closed_at?: string | null
          completed_at?: string | null
          craftsman_id?: string | null
          craftsman_name?: string | null
          craftsman_phone?: string | null
          created_at?: string
          customer_id: string
          description: string
          id?: string
          number?: number
          quote_cents?: number | null
          quote_note?: string | null
          quoted_at?: string | null
          scheduled_on?: string | null
          scheduled_period?: Database["public"]["Enums"]["day_period"] | null
          status?: Database["public"]["Enums"]["service_status"]
          status_reason?: string | null
          timing: Database["public"]["Enums"]["service_timing"]
          trade_id: number
          trade_name_ar: string
          trade_name_en: string
          updated_at?: string
          zone_id: number
          zone_name_ar: string
          zone_name_en: string
        }
        Update: {
          accepted_at?: string | null
          attempt_id?: string | null
          cancelled_from?: Database["public"]["Enums"]["service_status"] | null
          center_id?: number
          closed_at?: string | null
          completed_at?: string | null
          craftsman_id?: string | null
          craftsman_name?: string | null
          craftsman_phone?: string | null
          created_at?: string
          customer_id?: string
          description?: string
          id?: string
          number?: number
          quote_cents?: number | null
          quote_note?: string | null
          quoted_at?: string | null
          scheduled_on?: string | null
          scheduled_period?: Database["public"]["Enums"]["day_period"] | null
          status?: Database["public"]["Enums"]["service_status"]
          status_reason?: string | null
          timing?: Database["public"]["Enums"]["service_timing"]
          trade_id?: number
          trade_name_ar?: string
          trade_name_en?: string
          updated_at?: string
          zone_id?: number
          zone_name_ar?: string
          zone_name_en?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_requests_center_id_fkey"
            columns: ["center_id"]
            isOneToOne: false
            referencedRelation: "centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_requests_craftsman_id_fkey"
            columns: ["craftsman_id"]
            isOneToOne: false
            referencedRelation: "craftsmen"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "service_requests_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_requests_trade_id_fkey"
            columns: ["trade_id"]
            isOneToOne: false
            referencedRelation: "trades"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_requests_zone_id_center_id_fkey"
            columns: ["zone_id", "center_id"]
            isOneToOne: false
            referencedRelation: "zones"
            referencedColumns: ["id", "center_id"]
          },
        ]
      }
      store_categories: {
        Row: {
          created_at: string
          id: string
          is_hidden: boolean
          name: string
          name_en: string | null
          position: number
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_hidden?: boolean
          name: string
          name_en?: string | null
          position?: number
          store_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_hidden?: boolean
          name?: string
          name_en?: string | null
          position?: number
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_categories_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      store_hours: {
        Row: {
          closes_at: string
          created_at: string
          opens_at: string
          store_id: string
          updated_at: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          closes_at: string
          created_at?: string
          opens_at: string
          store_id: string
          updated_at?: string
          weekday: number
        }
        Update: {
          closes_at?: string
          created_at?: string
          opens_at?: string
          store_id?: string
          updated_at?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "store_hours_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      store_reviews: {
        Row: {
          comment: string | null
          created_at: string
          is_hidden: boolean
          order_id: string
          replied_at: string | null
          reply: string | null
          reviewer_name: string
          stars: number
          store_id: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          is_hidden?: boolean
          order_id: string
          replied_at?: string | null
          reply?: string | null
          reviewer_name: string
          stars: number
          store_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          is_hidden?: boolean
          order_id?: string
          replied_at?: string | null
          reply?: string | null
          reviewer_name?: string
          stars?: number
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_reviews_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_reviews_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      store_terms: {
        Row: {
          commission_bps: number
          created_at: string
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          commission_bps: number
          created_at?: string
          store_id: string
          updated_at?: string
        }
        Update: {
          commission_bps?: number
          created_at?: string
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_terms_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: true
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      stores: {
        Row: {
          address: string
          center_id: number
          cover_path: string | null
          created_at: string
          description: string | null
          description_en: string | null
          id: string
          is_paused: boolean
          logo_path: string | null
          merchant_id: string
          min_order_cents: number
          name: string
          name_en: string | null
          phone: string
          rating_avg: number | null
          rating_count: number
          rating_sum: number
          search_text: string
          section_id: number
          updated_at: string
          zone_id: number
        }
        ComputedFields: never
        Insert: {
          address: string
          center_id: number
          cover_path?: string | null
          created_at?: string
          description?: string | null
          description_en?: string | null
          id?: string
          is_paused?: boolean
          logo_path?: string | null
          merchant_id: string
          min_order_cents?: number
          name: string
          name_en?: string | null
          phone: string
          rating_avg?: never
          rating_count?: number
          rating_sum?: number
          search_text?: never
          section_id: number
          updated_at?: string
          zone_id: number
        }
        Update: {
          address?: string
          center_id?: number
          cover_path?: string | null
          created_at?: string
          description?: string | null
          description_en?: string | null
          id?: string
          is_paused?: boolean
          logo_path?: string | null
          merchant_id?: string
          min_order_cents?: number
          name?: string
          name_en?: string | null
          phone?: string
          rating_avg?: never
          rating_count?: number
          rating_sum?: number
          search_text?: never
          section_id?: number
          updated_at?: string
          zone_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "stores_center_id_fkey"
            columns: ["center_id"]
            isOneToOne: false
            referencedRelation: "centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stores_cover_path_fkey"
            columns: ["cover_path"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["path"]
          },
          {
            foreignKeyName: "stores_logo_path_fkey"
            columns: ["logo_path"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["path"]
          },
          {
            foreignKeyName: "stores_merchant_id_fkey"
            columns: ["merchant_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stores_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "sections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stores_zone_id_center_id_fkey"
            columns: ["zone_id", "center_id"]
            isOneToOne: false
            referencedRelation: "zones"
            referencedColumns: ["id", "center_id"]
          },
        ]
      }
      subscription_periods: {
        Row: {
          amount_cents: number | null
          craftsman_id: string
          created_at: string
          created_by: string | null
          ends_on: string
          id: number
          kind: Database["public"]["Enums"]["subscription_period_kind"]
          starts_on: string
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number | null
          craftsman_id: string
          created_at?: string
          created_by?: string | null
          ends_on: string
          id?: never
          kind: Database["public"]["Enums"]["subscription_period_kind"]
          starts_on: string
        }
        Update: {
          amount_cents?: number | null
          craftsman_id?: string
          created_at?: string
          created_by?: string | null
          ends_on?: string
          id?: never
          kind?: Database["public"]["Enums"]["subscription_period_kind"]
          starts_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_periods_craftsman_id_fkey"
            columns: ["craftsman_id"]
            isOneToOne: false
            referencedRelation: "craftsmen"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "subscription_periods_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      topup_requests: {
        Row: {
          amount_cents: number
          created_at: string
          id: string
          method: Database["public"]["Enums"]["topup_method"]
          profile_id: string
          receipt_path: string
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["review_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          id?: string
          method: Database["public"]["Enums"]["topup_method"]
          profile_id: string
          receipt_path: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["review_status"]
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          id?: string
          method?: Database["public"]["Enums"]["topup_method"]
          profile_id?: string
          receipt_path?: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["review_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "topup_requests_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "topup_requests_receipt_path_fkey"
            columns: ["receipt_path"]
            isOneToOne: true
            referencedRelation: "media"
            referencedColumns: ["path"]
          },
          {
            foreignKeyName: "topup_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trades: {
        Row: {
          created_at: string
          icon: string
          id: number
          image_path: string | null
          is_active: boolean
          name_ar: string
          name_en: string
          position: number
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          icon: string
          id?: never
          image_path?: string | null
          is_active?: boolean
          name_ar: string
          name_en: string
          position?: number
          slug?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          icon?: string
          id?: never
          image_path?: string | null
          is_active?: boolean
          name_ar?: string
          name_en?: string
          position?: number
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trades_image_path_fkey"
            columns: ["image_path"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["path"]
          },
        ]
      }
      wallet_entries: {
        Row: {
          amount_cents: number
          complaint_id: string | null
          created_at: string
          created_by: string | null
          id: number
          order_id: string | null
          payout_method: Database["public"]["Enums"]["payout_method"] | null
          period_starts_on: string | null
          profile_id: string
          reason: string | null
          request_id: string | null
          reward_grant_id: number | null
          service_request_id: string | null
          statement_id: number | null
          topup_id: string | null
          type: Database["public"]["Enums"]["wallet_entry_type"]
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          complaint_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: never
          order_id?: string | null
          payout_method?: Database["public"]["Enums"]["payout_method"] | null
          period_starts_on?: string | null
          profile_id: string
          reason?: string | null
          request_id?: string | null
          reward_grant_id?: number | null
          service_request_id?: string | null
          statement_id?: number | null
          topup_id?: string | null
          type: Database["public"]["Enums"]["wallet_entry_type"]
        }
        Update: {
          amount_cents?: number
          complaint_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: never
          order_id?: string | null
          payout_method?: Database["public"]["Enums"]["payout_method"] | null
          period_starts_on?: string | null
          profile_id?: string
          reason?: string | null
          request_id?: string | null
          reward_grant_id?: number | null
          service_request_id?: string | null
          statement_id?: number | null
          topup_id?: string | null
          type?: Database["public"]["Enums"]["wallet_entry_type"]
        }
        Relationships: [
          {
            foreignKeyName: "wallet_entries_complaint_id_fkey"
            columns: ["complaint_id"]
            isOneToOne: false
            referencedRelation: "complaints"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_entries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_entries_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_entries_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_entries_reward_grant_id_fkey"
            columns: ["reward_grant_id"]
            isOneToOne: true
            referencedRelation: "reward_grants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_entries_service_request_id_fkey"
            columns: ["service_request_id"]
            isOneToOne: false
            referencedRelation: "service_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_entries_statement_id_fkey"
            columns: ["statement_id"]
            isOneToOne: true
            referencedRelation: "commission_statements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_entries_topup_id_fkey"
            columns: ["topup_id"]
            isOneToOne: true
            referencedRelation: "topup_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      zones: {
        Row: {
          center_id: number
          created_at: string
          delivery_fee_cents: number
          delivery_minutes: number | null
          id: number
          is_active: boolean
          name_ar: string
          name_en: string
          position: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          center_id: number
          created_at?: string
          delivery_fee_cents: number
          delivery_minutes?: number | null
          id?: never
          is_active?: boolean
          name_ar: string
          name_en: string
          position?: number
          updated_at?: string
        }
        Update: {
          center_id?: number
          created_at?: string
          delivery_fee_cents?: number
          delivery_minutes?: number | null
          id?: never
          is_active?: boolean
          name_ar?: string
          name_en?: string
          position?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "zones_center_id_fkey"
            columns: ["center_id"]
            isOneToOne: false
            referencedRelation: "centers"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      wallet_balances: {
        Row: {
          balance_cents: number | null
          profile_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "wallet_entries_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      accept_order: {
        Args: { p_order_id: string; p_prep_minutes: number }
        Returns: undefined
      }
      accept_prescription_quote: {
        Args: {
          p_address_id: string
          p_coupon_code?: string
          p_id: string
          p_quoted_at: string
          p_total_cents: number
          p_wallet_cents?: number
        }
        Returns: string
      }
      adjust_wallet: {
        Args: {
          p_amount_cents: number
          p_profile_id: string
          p_reason: string
          p_request_id: string
        }
        Returns: undefined
      }
      admin_cancel_order: {
        Args: {
          p_from_driver_id?: string
          p_from_status: Database["public"]["Enums"]["order_status"]
          p_order_id: string
          p_reason: string
        }
        Returns: undefined
      }
      admin_cancel_service: {
        Args: {
          p_from_craftsman_id?: string
          p_from_status: Database["public"]["Enums"]["service_status"]
          p_id: string
          p_reason: string
        }
        Returns: undefined
      }
      admin_prescription_stats: { Args: { p_store_id: string }; Returns: Json }
      approve_service_quote: {
        Args: { p_id: string; p_quoted_at: string }
        Returns: undefined
      }
      assign_order: {
        Args: {
          p_driver_id: string
          p_from_driver_id?: string
          p_order_id: string
        }
        Returns: undefined
      }
      assign_service: {
        Args: {
          p_craftsman_id: string
          p_from_craftsman_id?: string
          p_id: string
        }
        Returns: undefined
      }
      can_read_media: { Args: { p_path: string }; Returns: boolean }
      cancel_order: { Args: { p_order_id: string }; Returns: undefined }
      cancel_prescription: { Args: { p_id: string }; Returns: undefined }
      cancel_service: { Args: { p_id: string }; Returns: undefined }
      change_partner_role: {
        Args: { p_role: Database["public"]["Enums"]["app_role"] }
        Returns: undefined
      }
      claim_order: { Args: { p_order_id: string }; Returns: undefined }
      claim_service: { Args: { p_id: string }; Returns: undefined }
      close_test_month: { Args: { p_merchant_phone: string }; Returns: number }
      commission_month: {
        Args: { p_month: string }
        Returns: {
          balance_cents: number
          commission_bps: number
          commission_cents: number
          merchant_id: string
          name: string
          orders_count: number
          sales_cents: number
          store_id: string
        }[]
      }
      complete_registration: {
        Args: {
          p_full_name: string
          p_invite_code?: string
          p_locale: Database["public"]["Enums"]["app_locale"]
          p_role: Database["public"]["Enums"]["app_role"]
        }
        Returns: {
          created_at: string
          deleted_at: string | null
          full_name: string | null
          id: string
          invite_code: string
          invited_by: string | null
          locale: Database["public"]["Enums"]["app_locale"] | null
          phone: string | null
          role: Database["public"]["Enums"]["app_role"]
          status: Database["public"]["Enums"]["account_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      complete_service: { Args: { p_id: string }; Returns: undefined }
      configure_media_cleanup: {
        Args: { p_secret: string; p_url: string }
        Returns: undefined
      }
      configure_push: {
        Args: { p_secret: string; p_url: string }
        Returns: undefined
      }
      confirm_media: { Args: { p_path: string }; Returns: undefined }
      confirm_return: { Args: { p_order_id: string }; Returns: undefined }
      coupon_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          cost_cents: number
          coupon_id: number
          sales_cents: number
          uses: number
        }[]
      }
      create_media: {
        Args: {
          p_content_type: string
          p_kind: Database["public"]["Enums"]["media_kind"]
          p_size_bytes: number
        }
        Returns: {
          content_type: string
          created_at: string
          is_private: boolean
          kind: Database["public"]["Enums"]["media_kind"]
          owner_id: string
          path: string
          size_bytes: number
          uploaded_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "media"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_test_order: {
        Args: { p_customer_phone: string; p_merchant_phone: string }
        Returns: number
      }
      decline_prescription_quote: {
        Args: { p_id: string; p_quoted_at: string }
        Returns: undefined
      }
      decline_service_quote: {
        Args: { p_id: string; p_quoted_at: string }
        Returns: undefined
      }
      end_test_subscription: {
        Args: { p_craftsman_phone: string; p_days: number }
        Returns: Database["public"]["Enums"]["subscription_status"]
      }
      extend_subscription: {
        Args: { p_craftsman_id: string; p_until: string }
        Returns: undefined
      }
      finish_media_deletions: {
        Args: { p_paths: string[] }
        Returns: undefined
      }
      forget_push_device: { Args: { p_endpoint: string }; Returns: undefined }
      forget_push_devices: { Args: { p_ids: string[] }; Returns: undefined }
      grant_admin: { Args: { p_phone: string }; Returns: undefined }
      list_subscriptions: {
        Args: {
          p_group: Database["public"]["Enums"]["subscription_group"]
          p_offset?: number
        }
        Returns: {
          balance_cents: number
          center_ar: string
          center_en: string
          craftsman_id: string
          ends_at: string
          name: string
          phone: string
          renews: boolean
          status: Database["public"]["Enums"]["subscription_status"]
          trades: Json
        }[]
      }
      list_wallets: {
        Args: { p_offset?: number; p_query: string; p_side: string }
        Returns: {
          balance_cents: number
          center_ar: string
          center_en: string
          last_topup_at: string
          name: string
          phone: string
          profile_id: string
          role: Database["public"]["Enums"]["app_role"]
        }[]
      }
      mark_delivered: { Args: { p_order_id: string }; Returns: undefined }
      mark_failed: {
        Args: {
          p_failure: Database["public"]["Enums"]["delivery_failure"]
          p_order_id: string
        }
        Returns: undefined
      }
      mark_picked_up: { Args: { p_order_id: string }; Returns: undefined }
      move_test_order: {
        Args: {
          p_driver_phone?: string
          p_number: number
          p_status: Database["public"]["Enums"]["order_status"]
        }
        Returns: undefined
      }
      my_crafting: { Args: Record<PropertyKey, never>; Returns: Json }
      my_driving: { Args: Record<PropertyKey, never>; Returns: Json }
      my_partner_application: {
        Args: Record<PropertyKey, never>
        Returns: {
          center_id: number
          id_card_back_path: string
          id_card_front_path: string
          photo_path: string
          rejection_reason: string
          reviewed_at: string
          section_id: number
          selfie_path: string
          store_address: string
          store_name: string
          store_phone: string
          submitted_at: string
          trade_ids: number[]
          zone_id: number
        }[]
      }
      my_rewards: { Args: Record<PropertyKey, never>; Returns: Json }
      my_sales: {
        Args: Record<PropertyKey, never>
        Returns: {
          commission_bps: number
          commission_cents: number
          orders_count: number
          sales_cents: number
        }[]
      }
      open_complaint: {
        Args: {
          p_description: string
          p_kind: Database["public"]["Enums"]["complaint_kind"]
          p_order_id: string
          p_photos: string[]
        }
        Returns: string
      }
      open_service_complaint: {
        Args: {
          p_description: string
          p_id: string
          p_kind: Database["public"]["Enums"]["complaint_kind"]
          p_photos: string[]
        }
        Returns: string
      }
      order_actions: {
        Args: { p_order_id: string }
        Returns: {
          can_complain: boolean
          can_review: boolean
        }[]
      }
      phone_status: { Args: { p_phone: string }; Returns: undefined }
      place_order: {
        Args: {
          p_address_id: string
          p_coupon_code?: string
          p_items: Json
          p_note: string
          p_prescription_path?: string
          p_request_id: string
          p_store_id: string
          p_total_cents: number
          p_wallet_cents?: number
        }
        Returns: string
      }
      price_prescription: {
        Args: {
          p_address_id: string
          p_coupon_code?: string
          p_id: string
          p_use_wallet?: boolean
        }
        Returns: Json
      }
      quote_cart: {
        Args: { p_items: Json; p_store_id: string; p_zone_id?: number }
        Returns: Json
      }
      quote_order: {
        Args: {
          p_coupon_code?: string
          p_items: Json
          p_store_id: string
          p_use_wallet?: boolean
          p_zone_id?: number
        }
        Returns: Json
      }
      quote_prescription: {
        Args: {
          p_id: string
          p_items: Json
          p_note?: string
          p_prep_minutes: number
          p_quoted_at?: string
        }
        Returns: undefined
      }
      quote_service: {
        Args: {
          p_cents: number
          p_id: string
          p_note: string
          p_quoted_at?: string
        }
        Returns: undefined
      }
      read_notifications: {
        Args: { p_ids?: number[]; p_until?: number }
        Returns: undefined
      }
      read_prescription_messages: {
        Args: { p_id: string; p_seen: string }
        Returns: undefined
      }
      record_payout: {
        Args: {
          p_amount_cents: number
          p_method: Database["public"]["Enums"]["payout_method"]
          p_profile_id: string
          p_request_id: string
        }
        Returns: undefined
      }
      reject_order: {
        Args: { p_order_id: string; p_reason: string }
        Returns: undefined
      }
      reject_prescription: {
        Args: { p_id: string; p_reason: string }
        Returns: undefined
      }
      release_order: {
        Args: { p_from_driver_id: string; p_order_id: string }
        Returns: undefined
      }
      release_service: {
        Args: { p_from_craftsman_id: string; p_id: string }
        Returns: undefined
      }
      reorder: {
        Args: {
          p_ids: number[]
          p_list: Database["public"]["Enums"]["ordered_list"]
        }
        Returns: undefined
      }
      reorder_menu: {
        Args: {
          p_ids: string[]
          p_list: Database["public"]["Enums"]["menu_list"]
        }
        Returns: undefined
      }
      reply_to_review: {
        Args: { p_id: string; p_reply: string }
        Returns: undefined
      }
      report_unpaid_return: {
        Args: { p_description: string; p_order_id: string }
        Returns: string
      }
      request_prescription: {
        Args: {
          p_address_id: string
          p_note?: string
          p_photos: string[]
          p_request_id: string
          p_store_id: string
        }
        Returns: string
      }
      request_service: {
        Args: {
          p_address_id: string
          p_attempt_id: string
          p_description: string
          p_on?: string
          p_period?: Database["public"]["Enums"]["day_period"]
          p_photos: string[]
          p_timing: Database["public"]["Enums"]["service_timing"]
          p_trade_id: number
        }
        Returns: string
      }
      request_topup: {
        Args: {
          p_amount_cents: number
          p_method: Database["public"]["Enums"]["topup_method"]
          p_receipt_path: string
        }
        Returns: string
      }
      resolve_complaint: {
        Args: {
          p_accept: boolean
          p_answer: string
          p_charge_store?: boolean
          p_complaint_id: string
          p_refund_cents?: number
        }
        Returns: undefined
      }
      review_order: {
        Args: {
          p_comment: string
          p_driver_stars?: number
          p_order_id: string
          p_store_stars: number
        }
        Returns: undefined
      }
      review_partner: {
        Args: {
          p_approve: boolean
          p_profile_id: string
          p_reason?: string
          p_submitted_at: string
        }
        Returns: undefined
      }
      review_service: {
        Args: { p_comment: string; p_id: string; p_stars: number }
        Returns: undefined
      }
      review_topup: {
        Args: { p_approve: boolean; p_reason?: string; p_topup_id: string }
        Returns: undefined
      }
      reward_report: { Args: { p_month: string }; Returns: Json }
      save_product: {
        Args: {
          p_category_id: string
          p_description: string
          p_groups: Json
          p_id: string
          p_image_path: string
          p_is_available: boolean
          p_name: string
          p_name_en: string
          p_price_cents: number
          p_requires_prescription: boolean
          p_sale_unit: Database["public"]["Enums"]["sale_unit"]
          p_updated_at: string
        }
        Returns: string
      }
      save_push_device: {
        Args: { p_auth: string; p_endpoint: string; p_p256dh: string }
        Returns: undefined
      }
      save_store_hours: { Args: { p_hours: Json }; Returns: undefined }
      search_products: {
        Args: { p_center_id: number; p_query: string }
        Returns: {
          category_id: string
          created_at: string
          description: string | null
          id: string
          image_path: string | null
          is_available: boolean
          name: string
          name_en: string | null
          position: number
          price_cents: number
          requires_prescription: boolean
          sale_unit: Database["public"]["Enums"]["sale_unit"]
          search_text: string
          store_id: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "products"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      send_prescription_message: {
        Args: {
          p_body?: string
          p_id: string
          p_message_id: string
          p_photo?: string
          p_seen?: string
        }
        Returns: string
      }
      service_actions: {
        Args: { p_id: string }
        Returns: {
          can_complain: boolean
          can_review: boolean
        }[]
      }
      set_account_status: {
        Args: {
          p_profile_id: string
          p_status: Database["public"]["Enums"]["account_status"]
        }
        Returns: undefined
      }
      set_craftsman_terms: {
        Args: {
          p_center_id: number
          p_profile_id: string
          p_trade_ids: number[]
        }
        Returns: undefined
      }
      set_partner_terms: {
        Args: {
          p_center_id: number
          p_commission_bps?: number
          p_free_until?: string
          p_profile_id: string
          p_zone_id?: number
        }
        Returns: undefined
      }
      set_review_hidden: {
        Args: {
          p_hidden: boolean
          p_id: string
          p_kind: Database["public"]["Enums"]["review_kind"]
        }
        Returns: undefined
      }
      set_subscription_renewal: {
        Args: { p_price_cents?: number; p_renews: boolean }
        Returns: undefined
      }
      stop_offer: {
        Args: { p_offer_id: string; p_stopped: boolean }
        Returns: undefined
      }
      submit_partner_application: {
        Args: {
          p_center_id: number
          p_id_card_back_path?: string
          p_id_card_front_path?: string
          p_photo_path?: string
          p_section_id?: number
          p_selfie_path?: string
          p_store_address?: string
          p_store_name?: string
          p_store_phone?: string
          p_trade_ids?: number[]
          p_zone_id?: number
        }
        Returns: undefined
      }
      subscription_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          follow: number
          free: number
          running: number
          stopped: number
          unpriced: number
        }[]
      }
      take_push_messages: {
        Args: { p_limit?: number }
        Returns: {
          auth: string
          details: Json
          device_id: string
          endpoint: string
          kind: string
          locale: Database["public"]["Enums"]["app_locale"]
          p256dh: string
          role: Database["public"]["Enums"]["app_role"]
          seconds_left: number
          subject_id: string
        }[]
      }
      take_unused_media: {
        Args: { p_limit?: number }
        Returns: {
          is_private: boolean
          path: string
        }[]
      }
      topup_accounts: {
        Args: Record<PropertyKey, never>
        Returns: {
          instapay: string
          vodafone_cash: string
        }[]
      }
      town_trades: {
        Args: { p_center_id: number }
        Returns: {
          trade_id: number
        }[]
      }
    }
    Enums: {
      account_status:
        | "incomplete"
        | "pending"
        | "active"
        | "rejected"
        | "suspended"
      app_locale: "ar" | "en"
      app_role: "customer" | "merchant" | "driver" | "craftsman" | "admin"
      banner_target: "store" | "section" | "coupon"
      brand_color: "yellow" | "orange" | "purple" | "teal" | "navy"
      center_status: "hidden" | "coming_soon" | "active"
      chat_author: "customer" | "pharmacy"
      complaint_kind:
        | "missing_item"
        | "wrong_item"
        | "quality"
        | "delay"
        | "refund_refused"
        | "other"
        | "overcharged"
        | "not_paid"
        | "no_show"
      complaint_status: "open" | "resolved" | "rejected"
      craftsman_state: "ready" | "off" | "expired"
      day_period: "morning" | "afternoon" | "evening"
      delivery_failure: "refused" | "absent" | "no_answer"
      discount_type: "percent" | "amount"
      driver_state: "ready" | "off" | "full" | "low_balance"
      media_kind:
        | "store_logo"
        | "store_cover"
        | "product_image"
        | "section_image"
        | "trade_image"
        | "banner_image"
        | "craftsman_photo"
        | "id_card"
        | "selfie"
        | "prescription"
        | "topup_receipt"
        | "complaint_photo"
        | "service_photo"
      menu_list: "categories" | "products"
      offer_target: "product" | "category" | "store" | "order"
      order_status:
        | "pending"
        | "accepted"
        | "driver_assigned"
        | "picked_up"
        | "delivered"
        | "rejected"
        | "cancelled"
        | "failed"
      ordered_list: "sections" | "trades" | "banners"
      payout_method: "instapay" | "vodafone_cash" | "cash"
      prescription_status:
        | "pending"
        | "quoted"
        | "accepted"
        | "declined"
        | "rejected"
        | "cancelled"
        | "expired"
      review_kind: "store" | "craftsman"
      review_status: "pending" | "approved" | "rejected"
      reward_kind: "monthly_orders" | "lifetime_orders" | "referral"
      sale_unit: "piece" | "kg"
      section_kind: "products" | "service"
      service_status:
        | "pending"
        | "accepted"
        | "quoted"
        | "approved"
        | "completed"
        | "rejected_after_quote"
        | "cancelled"
      service_timing: "now" | "scheduled"
      subscription_group: "follow" | "running" | "free" | "stopped"
      subscription_period_kind: "free" | "paid" | "extended"
      subscription_status: "trial" | "active" | "expired"
      topup_method: "instapay" | "vodafone_cash"
      wallet_entry_type:
        | "topup"
        | "order_fee"
        | "discount_compensation"
        | "failed_order_compensation"
        | "commission"
        | "subscription"
        | "refund"
        | "gift"
        | "order_reward"
        | "referral_reward"
        | "order_payment"
        | "order_payment_return"
        | "adjustment"
        | "payout"
        | "store_refund"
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
      account_status: [
        "incomplete",
        "pending",
        "active",
        "rejected",
        "suspended",
      ],
      app_locale: ["ar", "en"],
      app_role: ["customer", "merchant", "driver", "craftsman", "admin"],
      banner_target: ["store", "section", "coupon"],
      brand_color: ["yellow", "orange", "purple", "teal", "navy"],
      center_status: ["hidden", "coming_soon", "active"],
      chat_author: ["customer", "pharmacy"],
      complaint_kind: [
        "missing_item",
        "wrong_item",
        "quality",
        "delay",
        "refund_refused",
        "other",
        "overcharged",
        "not_paid",
        "no_show",
      ],
      complaint_status: ["open", "resolved", "rejected"],
      craftsman_state: ["ready", "off", "expired"],
      day_period: ["morning", "afternoon", "evening"],
      delivery_failure: ["refused", "absent", "no_answer"],
      discount_type: ["percent", "amount"],
      driver_state: ["ready", "off", "full", "low_balance"],
      media_kind: [
        "store_logo",
        "store_cover",
        "product_image",
        "section_image",
        "trade_image",
        "banner_image",
        "craftsman_photo",
        "id_card",
        "selfie",
        "prescription",
        "topup_receipt",
        "complaint_photo",
        "service_photo",
      ],
      menu_list: ["categories", "products"],
      offer_target: ["product", "category", "store", "order"],
      order_status: [
        "pending",
        "accepted",
        "driver_assigned",
        "picked_up",
        "delivered",
        "rejected",
        "cancelled",
        "failed",
      ],
      ordered_list: ["sections", "trades", "banners"],
      payout_method: ["instapay", "vodafone_cash", "cash"],
      prescription_status: [
        "pending",
        "quoted",
        "accepted",
        "declined",
        "rejected",
        "cancelled",
        "expired",
      ],
      review_kind: ["store", "craftsman"],
      review_status: ["pending", "approved", "rejected"],
      reward_kind: ["monthly_orders", "lifetime_orders", "referral"],
      sale_unit: ["piece", "kg"],
      section_kind: ["products", "service"],
      service_status: [
        "pending",
        "accepted",
        "quoted",
        "approved",
        "completed",
        "rejected_after_quote",
        "cancelled",
      ],
      service_timing: ["now", "scheduled"],
      subscription_group: ["follow", "running", "free", "stopped"],
      subscription_period_kind: ["free", "paid", "extended"],
      subscription_status: ["trial", "active", "expired"],
      topup_method: ["instapay", "vodafone_cash"],
      wallet_entry_type: [
        "topup",
        "order_fee",
        "discount_compensation",
        "failed_order_compensation",
        "commission",
        "subscription",
        "refund",
        "gift",
        "order_reward",
        "referral_reward",
        "order_payment",
        "order_payment_return",
        "adjustment",
        "payout",
        "store_refund",
      ],
    },
  },
} as const
