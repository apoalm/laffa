/** One vocabulary for the database, the API and the forms. The UI translates these. */
export const APP_ERROR_CODES = [
  'invalid_phone',
  'wrong_password',
  'code_invalid',
  'code_expired',
  'invite_code_not_found',
  'weak_password',
  'name_invalid',
  'too_many_requests',
  'too_many_codes',
  'sms_failed',
  'already_registered',
  'role_not_allowed',
  'not_authenticated',
  'media_not_allowed',
  'media_not_found',
  'file_type_not_supported',
  'file_too_large',
  'too_many_uploads',
  'not_allowed',
  'application_under_review',
  'application_changed',
  'partner_not_found',
  'reason_invalid',
  'center_not_available',
  'zone_not_available',
  'section_not_available',
  'trades_missing',
  'photos_missing',
  'photo_uploading',
  'store_name_invalid',
  'store_phone_invalid',
  'store_address_invalid',
  'commission_invalid',
  'date_invalid',
  'date_order_invalid',
  'center_needs_zone',
  'text_required',
  'number_invalid',
  'price_invalid',
  'choice_required',
  'both_languages',
  'order_not_found',
  'order_changed',
  'prep_time_invalid',
  'item_name_invalid',
  'item_changed',
  'label_invalid',
  'text_too_long',
  'options_missing',
  'options_limit_invalid',
  'too_many_options',
  'category_not_empty',
  'prescription_not_allowed',
  'hours_invalid',
  'discount_invalid',
  'discount_too_big',
  'offer_not_found',
  'offer_stopped',
  'store_not_available',
  'store_closed',
  'cart_empty',
  'cart_invalid',
  'cart_changed',
  'price_changed',
  'order_too_small',
  'order_too_big',
  'too_many_pending_orders',
  'address_not_found',
  'address_label_invalid',
  'street_invalid',
  'stars_required',
  'already_reviewed',
  'review_closed',
  'complaint_closed',
  'complaint_exists',
  'description_invalid',
  'too_many_photos',
  'network',
  'unknown',
] as const

export type AppErrorCode = (typeof APP_ERROR_CODES)[number]

export function isAppErrorCode(value: unknown): value is AppErrorCode {
  return (APP_ERROR_CODES as readonly unknown[]).includes(value)
}

export class AppError extends Error {
  readonly code: AppErrorCode

  constructor(code: AppErrorCode, options?: ErrorOptions) {
    super(code, options)
    this.name = 'AppError'
    this.code = code
  }
}
