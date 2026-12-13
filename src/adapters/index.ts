import { localAdapter } from './local/localAdapter'
import { isSupabaseConfigured } from './supabase/client'
import { supabaseAdapter } from './supabase/supabaseAdapter'
import type { IDataAdapter } from './types'

/**
 * 是否运行在云端真实多用户模式（配置了 VITE_SUPABASE_URL 与 Publishable Key 时自动切换）
 */
export const isCloudMode = isSupabaseConfigured

export const dataAdapter: IDataAdapter = isCloudMode ? supabaseAdapter : localAdapter
