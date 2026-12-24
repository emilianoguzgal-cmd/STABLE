
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "annual_expenses": {
                  Row: {
                    "amount": number,"category_id": string | null,"created_at": string,"due_date": string,"id": string,"is_active": boolean,"name": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"category_id"?: string | null,"created_at"?: string,"due_date": string,"id"?: string,"is_active"?: boolean,"name": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "amount"?: number,"category_id"?: string | null,"created_at"?: string,"due_date"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "annual_expenses_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    }
                  ]
                },"annual_set_asides": {
                  Row: {
                    "amount": number,"annual_expense_id": string,"created_at": string,"id": string,"period_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"annual_expense_id": string,"created_at"?: string,"id"?: string,"period_id": string,"user_id": string
                  }
                  Update: {
                    "amount"?: number,"annual_expense_id"?: string,"created_at"?: string,"id"?: string,"period_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "annual_set_asides_annual_expense_id_fkey"
      columns: ["annual_expense_id"]
isOneToOne: false
      referencedRelation: "annual_expenses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "annual_set_asides_period_id_fkey"
      columns: ["period_id"]
isOneToOne: false
      referencedRelation: "periods"
      referencedColumns: ["id"]
    }
                  ]
                },"categories": {
                  Row: {
                    "color": string,"created_at": string,"icon": string,"id": string,"is_hidden": boolean,"is_system": boolean,"name": string,"slug": string | null,"sort_order": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string,"created_at"?: string,"icon"?: string,"id"?: string,"is_hidden"?: boolean,"is_system"?: boolean,"name": string,"slug"?: string | null,"sort_order"?: number,"user_id": string
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"icon"?: string,"id"?: string,"is_hidden"?: boolean,"is_system"?: boolean,"name"?: string,"slug"?: string | null,"sort_order"?: number,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"credit_cards": {
                  Row: {
                    "bank": string | null,"created_at": string,"credit_limit": number | null,"cut_day": number,"due_day": number,"id": string,"is_active": boolean,"name": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bank"?: string | null,"created_at"?: string,"credit_limit"?: number | null,"cut_day": number,"due_day": number,"id"?: string,"is_active"?: boolean,"name": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "bank"?: string | null,"created_at"?: string,"credit_limit"?: number | null,"cut_day"?: number,"due_day"?: number,"id"?: string,"is_active"?: boolean,"name"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"exchange_rates": {
                  Row: {
                    "created_at": string,"currency": string,"date": string,"rate_micro": number,"source": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"currency": string,"date": string,"rate_micro": number,"source"?: string
                  }
                  Update: {
                    "created_at"?: string,"currency"?: string,"date"?: string,"rate_micro"?: number,"source"?: string
                  }
                  Relationships: [
                    
                  ]
                },"expense_groups": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"expense_templates": {
                  Row: {
                    "amount": number,"anchor_date": string | null,"category_id": string | null,"created_at": string,"due_day": number | null,"due_day2": number | null,"every_n_months": number | null,"frequency": Database["public"]['Enums']["frequency"] | null,"group_id": string | null,"id": string,"is_active": boolean,"is_autopay": boolean,"kind": Database["public"]['Enums']["template_kind"],"name": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"anchor_date"?: string | null,"category_id"?: string | null,"created_at"?: string,"due_day"?: number | null,"due_day2"?: number | null,"every_n_months"?: number | null,"frequency"?: Database["public"]['Enums']["frequency"] | null,"group_id"?: string | null,"id"?: string,"is_active"?: boolean,"is_autopay"?: boolean,"kind": Database["public"]['Enums']["template_kind"],"name": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "amount"?: number,"anchor_date"?: string | null,"category_id"?: string | null,"created_at"?: string,"due_day"?: number | null,"due_day2"?: number | null,"every_n_months"?: number | null,"frequency"?: Database["public"]['Enums']["frequency"] | null,"group_id"?: string | null,"id"?: string,"is_active"?: boolean,"is_autopay"?: boolean,"kind"?: Database["public"]['Enums']["template_kind"],"name"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_templates_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_templates_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "expense_groups"
      referencedColumns: ["id"]
    }
                  ]
                },"goal_movements": {
                  Row: {
                    "amount": number,"created_at": string,"goal_id": string,"id": string,"note": string | null,"period_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"goal_id": string,"id"?: string,"note"?: string | null,"period_id": string,"user_id": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"goal_id"?: string,"id"?: string,"note"?: string | null,"period_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "goal_movements_goal_id_fkey"
      columns: ["goal_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goal_movements_period_id_fkey"
      columns: ["period_id"]
isOneToOne: false
      referencedRelation: "periods"
      referencedColumns: ["id"]
    }
                  ]
                },"goals": {
                  Row: {
                    "color": string,"created_at": string,"icon": string,"id": string,"is_archived": boolean,"name": string,"target_amount": number,"target_date": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string,"created_at"?: string,"icon"?: string,"id"?: string,"is_archived"?: boolean,"name": string,"target_amount": number,"target_date"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"icon"?: string,"id"?: string,"is_archived"?: boolean,"name"?: string,"target_amount"?: number,"target_date"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"loan_payments": {
                  Row: {
                    "amount": number,"created_at": string,"date": string,"id": string,"loan_id": string,"period_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"date": string,"id"?: string,"loan_id": string,"period_id": string,"user_id": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"date"?: string,"id"?: string,"loan_id"?: string,"period_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "loan_payments_loan_id_fkey"
      columns: ["loan_id"]
isOneToOne: false
      referencedRelation: "loans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "loan_payments_period_id_fkey"
      columns: ["period_id"]
isOneToOne: false
      referencedRelation: "periods"
      referencedColumns: ["id"]
    }
                  ]
                },"loans": {
                  Row: {
                    "amount": number,"created_at": string,"date": string,"direction": string,"due_date": string | null,"id": string,"note": string | null,"period_id": string,"person": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"date": string,"direction": string,"due_date"?: string | null,"id"?: string,"note"?: string | null,"period_id": string,"person": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"date"?: string,"direction"?: string,"due_date"?: string | null,"id"?: string,"note"?: string | null,"period_id"?: string,"person"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "loans_period_id_fkey"
      columns: ["period_id"]
isOneToOne: false
      referencedRelation: "periods"
      referencedColumns: ["id"]
    }
                  ]
                },"periods": {
                  Row: {
                    "carryover_amount": number,"close_reviewed": boolean,"closed_at": string | null,"created_at": string,"end_date": string,"id": string,"start_date": string,"status": Database["public"]['Enums']["period_status"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "carryover_amount"?: number,"close_reviewed"?: boolean,"closed_at"?: string | null,"created_at"?: string,"end_date": string,"id"?: string,"start_date": string,"status"?: Database["public"]['Enums']["period_status"],"user_id": string
                  }
                  Update: {
                    "carryover_amount"?: number,"close_reviewed"?: boolean,"closed_at"?: string | null,"created_at"?: string,"end_date"?: string,"id"?: string,"start_date"?: string,"status"?: Database["public"]['Enums']["period_status"],"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"currency": string,"display_name": string | null,"income_amount": number,"income_type": Database["public"]['Enums']["income_type"],"onboarding_completed": boolean,"period_start_day1": number,"period_start_day2": number,"period_type": Database["public"]['Enums']["period_type"],"timezone": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"currency"?: string,"display_name"?: string | null,"income_amount"?: number,"income_type"?: Database["public"]['Enums']["income_type"],"onboarding_completed"?: boolean,"period_start_day1"?: number,"period_start_day2"?: number,"period_type"?: Database["public"]['Enums']["period_type"],"timezone"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"currency"?: string,"display_name"?: string | null,"income_amount"?: number,"income_type"?: Database["public"]['Enums']["income_type"],"onboarding_completed"?: boolean,"period_start_day1"?: number,"period_start_day2"?: number,"period_type"?: Database["public"]['Enums']["period_type"],"timezone"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"shared_expenses": {
                  Row: {
                    "amount": number,"category_slug": string | null,"created_at": string,"created_by": string,"date": string,"description": string,"group_id": string,"id": string,"paid_by": string,"shares": NonNullable<Json>,"split_type": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"category_slug"?: string | null,"created_at"?: string,"created_by"?: string,"date": string,"description": string,"group_id": string,"id"?: string,"paid_by": string,"shares": NonNullable<Json>,"split_type": string,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"category_slug"?: string | null,"created_at"?: string,"created_by"?: string,"date"?: string,"description"?: string,"group_id"?: string,"id"?: string,"paid_by"?: string,"shares"?: NonNullable<Json>,"split_type"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shared_expenses_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "shared_groups"
      referencedColumns: ["id"]
    }
                  ]
                },"shared_groups": {
                  Row: {
                    "created_at": string,"created_by": string,"id": string,"invite_code": string,"is_archived": boolean,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by": string,"id"?: string,"invite_code": string,"is_archived"?: boolean,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"id"?: string,"invite_code"?: string,"is_archived"?: boolean,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"shared_members": {
                  Row: {
                    "display_name": string,"group_id": string,"joined_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "display_name": string,"group_id": string,"joined_at"?: string,"user_id": string
                  }
                  Update: {
                    "display_name"?: string,"group_id"?: string,"joined_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shared_members_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "shared_groups"
      referencedColumns: ["id"]
    }
                  ]
                },"shared_settlements": {
                  Row: {
                    "amount": number,"created_at": string,"created_by": string,"date": string,"from_user": string,"group_id": string,"id": string,"to_user": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"created_by"?: string,"date": string,"from_user": string,"group_id": string,"id"?: string,"to_user": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"created_by"?: string,"date"?: string,"from_user"?: string,"group_id"?: string,"id"?: string,"to_user"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shared_settlements_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "shared_groups"
      referencedColumns: ["id"]
    }
                  ]
                },"transactions": {
                  Row: {
                    "amount": number,"card_id": string | null,"card_kind": string | null,"card_statement": string | null,"category_id": string | null,"created_at": string,"currency": string | null,"date": string,"dedupe_key": string | null,"fx_rate_micro": number | null,"id": string,"income_tag": Database["public"]['Enums']["income_tag"] | null,"msi_months": number | null,"note": string | null,"original_amount": number | null,"paid_at": string | null,"period_id": string,"status": Database["public"]['Enums']["transaction_status"],"template_id": string | null,"type": Database["public"]['Enums']["transaction_type"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"card_id"?: string | null,"card_kind"?: string | null,"card_statement"?: string | null,"category_id"?: string | null,"created_at"?: string,"currency"?: string | null,"date": string,"dedupe_key"?: string | null,"fx_rate_micro"?: number | null,"id"?: string,"income_tag"?: Database["public"]['Enums']["income_tag"] | null,"msi_months"?: number | null,"note"?: string | null,"original_amount"?: number | null,"paid_at"?: string | null,"period_id": string,"status"?: Database["public"]['Enums']["transaction_status"],"template_id"?: string | null,"type": Database["public"]['Enums']["transaction_type"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "amount"?: number,"card_id"?: string | null,"card_kind"?: string | null,"card_statement"?: string | null,"category_id"?: string | null,"created_at"?: string,"currency"?: string | null,"date"?: string,"dedupe_key"?: string | null,"fx_rate_micro"?: number | null,"id"?: string,"income_tag"?: Database["public"]['Enums']["income_tag"] | null,"msi_months"?: number | null,"note"?: string | null,"original_amount"?: number | null,"paid_at"?: string | null,"period_id"?: string,"status"?: Database["public"]['Enums']["transaction_status"],"template_id"?: string | null,"type"?: Database["public"]['Enums']["transaction_type"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "transactions_card_id_fkey"
      columns: ["card_id"]
isOneToOne: false
      referencedRelation: "credit_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_period_id_fkey"
      columns: ["period_id"]
isOneToOne: false
      referencedRelation: "periods"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "expense_templates"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "create_shared_group":
{ Args: { "p_display_name": string,"p_name": string }; Returns: {
              "created_at": string,
"created_by": string,
"id": string,
"invite_code": string,
"is_archived": boolean,
"name": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "shared_groups"
        isOneToOne: true
        isSetofReturn: false
      } },
"delete_my_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"join_shared_group":
{ Args: { "p_code": string,"p_display_name": string }; Returns: string
                           }
          }
          Enums: {
            "frequency": "semanal"|"quincenal"|"mensual"|"bimestral"|"trimestral"|"semestral"|"anual"|"cada_n_meses","income_tag": "fijo"|"variable"|"bono"|"aguinaldo"|"ptu"|"venta"|"freelance"|"otro","income_type": "fijo"|"variable","period_status": "abierto"|"cerrado","period_type": "mensual"|"quincenal","template_kind": "fijo"|"recibo"|"variable","transaction_status": "pendiente"|"pagado"|"descartado","transaction_type": "ingreso"|"gasto"|"ajuste"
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
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "frequency": ["semanal", "quincenal", "mensual", "bimestral", "trimestral", "semestral", "anual", "cada_n_meses"],"income_tag": ["fijo", "variable", "bono", "aguinaldo", "ptu", "venta", "freelance", "otro"],"income_type": ["fijo", "variable"],"period_status": ["abierto", "cerrado"],"period_type": ["mensual", "quincenal"],"template_kind": ["fijo", "recibo", "variable"],"transaction_status": ["pendiente", "pagado", "descartado"],"transaction_type": ["ingreso", "gasto", "ajuste"]
          }
        }
} as const
