import { createClient } from '@supabase/supabase-js'

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string) || ''
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string) || ''

// Instantiate the Supabase client conditionally to allow seamless offline operations.
// If variables are missing, supabase is exported as null, prompting the CRM 
// application to fallback transparently to local browser storage persistence.
export const supabase = (supabaseUrl && supabaseAnonKey)
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null
