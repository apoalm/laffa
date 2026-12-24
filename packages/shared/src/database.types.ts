
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "app_settings": {
                  Row: {
                    "default_locale": Database["public"]['Enums']["app_locale"],"id": boolean,"support_phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "default_locale"?: Database["public"]['Enums']["app_locale"],"id"?: boolean,"support_phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "default_locale"?: Database["public"]['Enums']["app_locale"],"id"?: boolean,"support_phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"center_sections": {
                  Row: {
                    "center_id": number,"created_at": string,"section_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "center_id": number,"created_at"?: string,"section_id": number
                  }
                  Update: {
                    "center_id"?: number,"created_at"?: string,"section_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "center_sections_center_id_fkey"
      columns: ["center_id"]
isOneToOne: false
      referencedRelation: "centers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "center_sections_section_id_fkey"
      columns: ["section_id"]
isOneToOne: false
      referencedRelation: "sections"
      referencedColumns: ["id"]
    }
                  ]
                },"centers": {
                  Row: {
                    "created_at": string,"governorate_id": number,"id": number,"max_open_now_jobs": number,"max_open_orders_per_driver": number,"max_order_cents": number,"name_ar": string,"name_en": string,"position": number,"slug": string,"status": Database["public"]['Enums']["center_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"governorate_id": number,"id"?: never,"max_open_now_jobs"?: number,"max_open_orders_per_driver"?: number,"max_order_cents"?: number,"name_ar": string,"name_en": string,"position"?: number,"slug": string,"status"?: Database["public"]['Enums']["center_status"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"governorate_id"?: number,"id"?: never,"max_open_now_jobs"?: number,"max_open_orders_per_driver"?: number,"max_order_cents"?: number,"name_ar"?: string,"name_en"?: string,"position"?: number,"slug"?: string,"status"?: Database["public"]['Enums']["center_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "centers_governorate_id_fkey"
      columns: ["governorate_id"]
isOneToOne: false
      referencedRelation: "governorates"
      referencedColumns: ["id"]
    }
                  ]
                },"craftsman_subscriptions": {
                  Row: {
                    "craftsman_id": string,"created_at": string,"ends_at": string,"status": Database["public"]['Enums']["subscription_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "craftsman_id": string,"created_at"?: string,"ends_at": string,"status"?: Database["public"]['Enums']["subscription_status"],"updated_at"?: string
                  }
                  Update: {
                    "craftsman_id"?: string,"created_at"?: string,"ends_at"?: string,"status"?: Database["public"]['Enums']["subscription_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "craftsman_subscriptions_craftsman_id_fkey"
      columns: ["craftsman_id"]
isOneToOne: true
      referencedRelation: "craftsmen"
      referencedColumns: ["profile_id"]
    }
                  ]
                },"craftsman_trades": {
                  Row: {
                    "craftsman_id": string,"created_at": string,"trade_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "craftsman_id": string,"created_at"?: string,"trade_id": number
                  }
                  Update: {
                    "craftsman_id"?: string,"created_at"?: string,"trade_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "craftsman_trades_craftsman_id_fkey"
      columns: ["craftsman_id"]
isOneToOne: false
      referencedRelation: "craftsmen"
      referencedColumns: ["profile_id"]
    },{
      foreignKeyName: "craftsman_trades_trade_id_fkey"
      columns: ["trade_id"]
isOneToOne: false
      referencedRelation: "trades"
      referencedColumns: ["id"]
    }
                  ]
                },"craftsmen": {
                  Row: {
                    "center_id": number,"completed_jobs": number,"created_at": string,"is_available": boolean,"photo_path": string | null,"profile_id": string,"rating_avg": number | null,"rating_count": number,"rating_sum": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "center_id": number,"completed_jobs"?: number,"created_at"?: string,"is_available"?: boolean,"photo_path"?: string | null,"profile_id": string,"rating_avg"?: never,"rating_count"?: number,"rating_sum"?: number,"updated_at"?: string
                  }
                  Update: {
                    "center_id"?: number,"completed_jobs"?: number,"created_at"?: string,"is_available"?: boolean,"photo_path"?: string | null,"profile_id"?: string,"rating_avg"?: never,"rating_count"?: number,"rating_sum"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "craftsmen_center_id_fkey"
      columns: ["center_id"]
isOneToOne: false
      referencedRelation: "centers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "craftsmen_photo_path_fkey"
      columns: ["photo_path"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["path"]
    },{
      foreignKeyName: "craftsmen_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"drivers": {
                  Row: {
                    "center_id": number,"created_at": string,"free_until": string | null,"is_available": boolean,"profile_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "center_id": number,"created_at"?: string,"free_until"?: string | null,"is_available"?: boolean,"profile_id": string,"updated_at"?: string
                  }
                  Update: {
                    "center_id"?: number,"created_at"?: string,"free_until"?: string | null,"is_available"?: boolean,"profile_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "drivers_center_id_fkey"
      columns: ["center_id"]
isOneToOne: false
      referencedRelation: "centers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "drivers_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"governorates": {
                  Row: {
                    "created_at": string,"id": number,"name_ar": string,"name_en": string,"position": number,"slug": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"name_ar": string,"name_en": string,"position"?: number,"slug": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"name_ar"?: string,"name_en"?: string,"position"?: number,"slug"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"media": {
                  Row: {
                    "content_type": string,"created_at": string,"is_private": boolean,"kind": Database["public"]['Enums']["media_kind"],"owner_id": string,"path": string,"size_bytes": number,"uploaded_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "content_type": string,"created_at"?: string,"is_private"?: never,"kind": Database["public"]['Enums']["media_kind"],"owner_id": string,"path": string,"size_bytes": number,"uploaded_at"?: string | null
                  }
                  Update: {
                    "content_type"?: string,"created_at"?: string,"is_private"?: never,"kind"?: Database["public"]['Enums']["media_kind"],"owner_id"?: string,"path"?: string,"size_bytes"?: number,"uploaded_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "media_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"partner_applications": {
                  Row: {
                    "id_card_back_path": string | null,"id_card_front_path": string | null,"profile_id": string,"rejection_reason": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"selfie_path": string | null,"submitted_at": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id_card_back_path"?: string | null,"id_card_front_path"?: string | null,"profile_id": string,"rejection_reason"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"selfie_path"?: string | null,"submitted_at"?: string,"updated_at"?: string
                  }
                  Update: {
                    "id_card_back_path"?: string | null,"id_card_front_path"?: string | null,"profile_id"?: string,"rejection_reason"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"selfie_path"?: string | null,"submitted_at"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "partner_applications_id_card_back_path_fkey"
      columns: ["id_card_back_path"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["path"]
    },{
      foreignKeyName: "partner_applications_id_card_front_path_fkey"
      columns: ["id_card_front_path"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["path"]
    },{
      foreignKeyName: "partner_applications_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "partner_applications_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "partner_applications_selfie_path_fkey"
      columns: ["selfie_path"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["path"]
    }
                  ]
                },"platform_settings": {
                  Row: {
                    "complaint_hours": number,"craftsman_accept_minutes": number,"default_commission_bps": number,"driver_accept_minutes": number,"driver_fee_cents": number,"failed_orders_alert": number,"free_months": number,"id": boolean,"merchant_response_minutes": number,"review_days": number,"subscription_cents": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "complaint_hours"?: number,"craftsman_accept_minutes"?: number,"default_commission_bps"?: number,"driver_accept_minutes"?: number,"driver_fee_cents"?: number,"failed_orders_alert"?: number,"free_months"?: number,"id"?: boolean,"merchant_response_minutes"?: number,"review_days"?: number,"subscription_cents"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "complaint_hours"?: number,"craftsman_accept_minutes"?: number,"default_commission_bps"?: number,"driver_accept_minutes"?: number,"driver_fee_cents"?: number,"failed_orders_alert"?: number,"free_months"?: number,"id"?: boolean,"merchant_response_minutes"?: number,"review_days"?: number,"subscription_cents"?: number | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"product_option_groups": {
                  Row: {
                    "created_at": string,"id": string,"max_select": number,"min_select": number,"name": string,"name_en": string | null,"position": number,"product_id": string,"store_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"max_select"?: number,"min_select"?: number,"name": string,"name_en"?: string | null,"position"?: number,"product_id": string,"store_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"max_select"?: number,"min_select"?: number,"name"?: string,"name_en"?: string | null,"position"?: number,"product_id"?: string,"store_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_option_groups_product_id_store_id_fkey"
      columns: ["product_id","store_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","store_id"]
    }
                  ]
                },"product_options": {
                  Row: {
                    "created_at": string,"group_id": string,"id": string,"is_available": boolean,"name": string,"name_en": string | null,"position": number,"price_cents": number,"store_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"group_id": string,"id"?: string,"is_available"?: boolean,"name": string,"name_en"?: string | null,"position"?: number,"price_cents"?: number,"store_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"group_id"?: string,"id"?: string,"is_available"?: boolean,"name"?: string,"name_en"?: string | null,"position"?: number,"price_cents"?: number,"store_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_options_group_id_store_id_fkey"
      columns: ["group_id","store_id"]
isOneToOne: false
      referencedRelation: "product_option_groups"
      referencedColumns: ["id","store_id"]
    }
                  ]
                },"products": {
                  Row: {
                    "category_id": string,"created_at": string,"description": string | null,"id": string,"image_path": string | null,"is_available": boolean,"name": string,"name_en": string | null,"position": number,"price_cents": number,"requires_prescription": boolean,"sale_unit": Database["public"]['Enums']["sale_unit"],"search_text": string,"store_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id": string,"created_at"?: string,"description"?: string | null,"id"?: string,"image_path"?: string | null,"is_available"?: boolean,"name": string,"name_en"?: string | null,"position"?: number,"price_cents": number,"requires_prescription"?: boolean,"sale_unit"?: Database["public"]['Enums']["sale_unit"],"search_text"?: never,"store_id": string,"updated_at"?: string
                  }
                  Update: {
                    "category_id"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"image_path"?: string | null,"is_available"?: boolean,"name"?: string,"name_en"?: string | null,"position"?: number,"price_cents"?: number,"requires_prescription"?: boolean,"sale_unit"?: Database["public"]['Enums']["sale_unit"],"search_text"?: never,"store_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_category_id_store_id_fkey"
      columns: ["category_id","store_id"]
isOneToOne: false
      referencedRelation: "store_categories"
      referencedColumns: ["id","store_id"]
    },{
      foreignKeyName: "products_image_path_fkey"
      columns: ["image_path"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["path"]
    },{
      foreignKeyName: "products_store_id_fkey"
      columns: ["store_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"full_name": string | null,"id": string,"invite_code": string,"invited_by": string | null,"locale": Database["public"]['Enums']["app_locale"] | null,"phone": string | null,"role": Database["public"]['Enums']["app_role"],"status": Database["public"]['Enums']["account_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"full_name"?: string | null,"id": string,"invite_code": string,"invited_by"?: string | null,"locale"?: Database["public"]['Enums']["app_locale"] | null,"phone"?: string | null,"role"?: Database["public"]['Enums']["app_role"],"status"?: Database["public"]['Enums']["account_status"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"full_name"?: string | null,"id"?: string,"invite_code"?: string,"invited_by"?: string | null,"locale"?: Database["public"]['Enums']["app_locale"] | null,"phone"?: string | null,"role"?: Database["public"]['Enums']["app_role"],"status"?: Database["public"]['Enums']["account_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"sections": {
                  Row: {
                    "color": Database["public"]['Enums']["brand_color"],"created_at": string,"icon": string,"id": number,"image_path": string | null,"is_active": boolean,"is_returnable": boolean | null,"kind": Database["public"]['Enums']["section_kind"],"name_ar": string,"name_en": string,"position": number,"slug": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color": Database["public"]['Enums']["brand_color"],"created_at"?: string,"icon": string,"id"?: never,"image_path"?: string | null,"is_active"?: boolean,"is_returnable"?: boolean | null,"kind": Database["public"]['Enums']["section_kind"],"name_ar": string,"name_en": string,"position"?: number,"slug": string,"updated_at"?: string
                  }
                  Update: {
                    "color"?: Database["public"]['Enums']["brand_color"],"created_at"?: string,"icon"?: string,"id"?: never,"image_path"?: string | null,"is_active"?: boolean,"is_returnable"?: boolean | null,"kind"?: Database["public"]['Enums']["section_kind"],"name_ar"?: string,"name_en"?: string,"position"?: number,"slug"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sections_image_path_fkey"
      columns: ["image_path"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["path"]
    }
                  ]
                },"store_categories": {
                  Row: {
                    "created_at": string,"id": string,"is_hidden": boolean,"name": string,"name_en": string | null,"position": number,"store_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_hidden"?: boolean,"name": string,"name_en"?: string | null,"position"?: number,"store_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_hidden"?: boolean,"name"?: string,"name_en"?: string | null,"position"?: number,"store_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "store_categories_store_id_fkey"
      columns: ["store_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id"]
    }
                  ]
                },"store_hours": {
                  Row: {
                    "closes_at": string,"created_at": string,"opens_at": string,"store_id": string,"updated_at": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "closes_at": string,"created_at"?: string,"opens_at": string,"store_id": string,"updated_at"?: string,"weekday": number
                  }
                  Update: {
                    "closes_at"?: string,"created_at"?: string,"opens_at"?: string,"store_id"?: string,"updated_at"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "store_hours_store_id_fkey"
      columns: ["store_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id"]
    }
                  ]
                },"store_terms": {
                  Row: {
                    "commission_bps": number,"created_at": string,"store_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "commission_bps": number,"created_at"?: string,"store_id": string,"updated_at"?: string
                  }
                  Update: {
                    "commission_bps"?: number,"created_at"?: string,"store_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "store_terms_store_id_fkey"
      columns: ["store_id"]
isOneToOne: true
      referencedRelation: "stores"
      referencedColumns: ["id"]
    }
                  ]
                },"stores": {
                  Row: {
                    "address": string,"center_id": number,"cover_path": string | null,"created_at": string,"description": string | null,"description_en": string | null,"id": string,"is_paused": boolean,"logo_path": string | null,"merchant_id": string,"min_order_cents": number,"name": string,"name_en": string | null,"phone": string,"rating_avg": number | null,"rating_count": number,"rating_sum": number,"search_text": string,"section_id": number,"updated_at": string,"zone_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "address": string,"center_id": number,"cover_path"?: string | null,"created_at"?: string,"description"?: string | null,"description_en"?: string | null,"id"?: string,"is_paused"?: boolean,"logo_path"?: string | null,"merchant_id": string,"min_order_cents"?: number,"name": string,"name_en"?: string | null,"phone": string,"rating_avg"?: never,"rating_count"?: number,"rating_sum"?: number,"search_text"?: never,"section_id": number,"updated_at"?: string,"zone_id": number
                  }
                  Update: {
                    "address"?: string,"center_id"?: number,"cover_path"?: string | null,"created_at"?: string,"description"?: string | null,"description_en"?: string | null,"id"?: string,"is_paused"?: boolean,"logo_path"?: string | null,"merchant_id"?: string,"min_order_cents"?: number,"name"?: string,"name_en"?: string | null,"phone"?: string,"rating_avg"?: never,"rating_count"?: number,"rating_sum"?: number,"search_text"?: never,"section_id"?: number,"updated_at"?: string,"zone_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "stores_center_id_fkey"
      columns: ["center_id"]
isOneToOne: false
      referencedRelation: "centers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stores_cover_path_fkey"
      columns: ["cover_path"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["path"]
    },{
      foreignKeyName: "stores_logo_path_fkey"
      columns: ["logo_path"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["path"]
    },{
      foreignKeyName: "stores_merchant_id_fkey"
      columns: ["merchant_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stores_section_id_fkey"
      columns: ["section_id"]
isOneToOne: false
      referencedRelation: "sections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stores_zone_id_center_id_fkey"
      columns: ["zone_id","center_id"]
isOneToOne: false
      referencedRelation: "zones"
      referencedColumns: ["id","center_id"]
    }
                  ]
                },"trades": {
                  Row: {
                    "created_at": string,"icon": string,"id": number,"image_path": string | null,"is_active": boolean,"name_ar": string,"name_en": string,"position": number,"slug": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"icon": string,"id"?: never,"image_path"?: string | null,"is_active"?: boolean,"name_ar": string,"name_en": string,"position"?: number,"slug": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"icon"?: string,"id"?: never,"image_path"?: string | null,"is_active"?: boolean,"name_ar"?: string,"name_en"?: string,"position"?: number,"slug"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "trades_image_path_fkey"
      columns: ["image_path"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["path"]
    }
                  ]
                },"zones": {
                  Row: {
                    "center_id": number,"created_at": string,"delivery_fee_cents": number,"delivery_minutes": number | null,"id": number,"is_active": boolean,"name_ar": string,"name_en": string,"position": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "center_id": number,"created_at"?: string,"delivery_fee_cents": number,"delivery_minutes"?: number | null,"id"?: never,"is_active"?: boolean,"name_ar": string,"name_en": string,"position"?: number,"updated_at"?: string
                  }
                  Update: {
                    "center_id"?: number,"created_at"?: string,"delivery_fee_cents"?: number,"delivery_minutes"?: number | null,"id"?: never,"is_active"?: boolean,"name_ar"?: string,"name_en"?: string,"position"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "zones_center_id_fkey"
      columns: ["center_id"]
isOneToOne: false
      referencedRelation: "centers"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "complete_registration":
{ Args: { "p_full_name": string,"p_invite_code"?: string,"p_locale": Database["public"]['Enums']["app_locale"],"p_role": Database["public"]['Enums']["app_role"] }; Returns: {
              "created_at": string,
"deleted_at": string | null,
"full_name": string | null,
"id": string,
"invite_code": string,
"invited_by": string | null,
"locale": Database["public"]['Enums']["app_locale"] | null,
"phone": string | null,
"role": Database["public"]['Enums']["app_role"],
"status": Database["public"]['Enums']["account_status"],
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "profiles"
        isOneToOne: true
        isSetofReturn: false
      } },
"confirm_media":
{ Args: { "p_path": string }; Returns: undefined
                           },
"create_media":
{ Args: { "p_content_type": string,"p_kind": Database["public"]['Enums']["media_kind"],"p_size_bytes": number }; Returns: {
              "content_type": string,
"created_at": string,
"is_private": boolean,
"kind": Database["public"]['Enums']["media_kind"],
"owner_id": string,
"path": string,
"size_bytes": number,
"uploaded_at": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "media"
        isOneToOne: true
        isSetofReturn: false
      } },
"grant_admin":
{ Args: { "p_phone": string }; Returns: undefined
                           },
"phone_status":
{ Args: { "p_phone": string }; Returns: undefined
                           }
          }
          Enums: {
            "account_status": "incomplete"|"pending"|"active"|"rejected"|"suspended","app_locale": "ar"|"en","app_role": "customer"|"merchant"|"driver"|"craftsman"|"admin","brand_color": "yellow"|"orange"|"purple"|"teal"|"navy","center_status": "hidden"|"coming_soon"|"active","media_kind": "store_logo"|"store_cover"|"product_image"|"section_image"|"trade_image"|"banner_image"|"craftsman_photo"|"id_card"|"selfie"|"prescription"|"topup_receipt"|"complaint_photo"|"service_photo","sale_unit": "piece"|"kg","section_kind": "products"|"service","subscription_status": "trial"|"active"|"expired"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "account_status": ["incomplete", "pending", "active", "rejected", "suspended"],"app_locale": ["ar", "en"],"app_role": ["customer", "merchant", "driver", "craftsman", "admin"],"brand_color": ["yellow", "orange", "purple", "teal", "navy"],"center_status": ["hidden", "coming_soon", "active"],"media_kind": ["store_logo", "store_cover", "product_image", "section_image", "trade_image", "banner_image", "craftsman_photo", "id_card", "selfie", "prescription", "topup_receipt", "complaint_photo", "service_photo"],"sale_unit": ["piece", "kg"],"section_kind": ["products", "service"],"subscription_status": ["trial", "active", "expired"]
          }
        }
} as const
