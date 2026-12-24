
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
            "account_status": "incomplete"|"pending"|"active"|"rejected"|"suspended","app_locale": "ar"|"en","app_role": "customer"|"merchant"|"driver"|"craftsman"|"admin","brand_color": "yellow"|"orange"|"purple"|"teal"|"navy","center_status": "hidden"|"coming_soon"|"active","media_kind": "store_logo"|"store_cover"|"product_image"|"section_image"|"trade_image"|"banner_image"|"craftsman_photo"|"id_card"|"selfie"|"prescription"|"topup_receipt"|"complaint_photo"|"service_photo","section_kind": "products"|"service"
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
            "account_status": ["incomplete", "pending", "active", "rejected", "suspended"],"app_locale": ["ar", "en"],"app_role": ["customer", "merchant", "driver", "craftsman", "admin"],"brand_color": ["yellow", "orange", "purple", "teal", "navy"],"center_status": ["hidden", "coming_soon", "active"],"media_kind": ["store_logo", "store_cover", "product_image", "section_image", "trade_image", "banner_image", "craftsman_photo", "id_card", "selfie", "prescription", "topup_receipt", "complaint_photo", "service_photo"],"section_kind": ["products", "service"]
          }
        }
} as const
