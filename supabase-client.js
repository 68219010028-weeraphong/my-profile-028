const SUPABASE_URL = 'https://gspfjbcbdpkoosiiqpex.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable__w6_2W5m2JNO3U09HBLfHw_qMBzZM05';

if (
    !window.supabaseClient &&
    window.supabase &&
    typeof window.supabase.createClient === 'function'
) {
    window.supabaseClient = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY
    );
}
