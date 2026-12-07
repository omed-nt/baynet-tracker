import { createClient } from "@supabase/supabase-js";

const supabaseUrl = "https://hqkibwrcbolvtcectgho.supabase.co";
const supabaseAnonKey = "sb_publishable_WIFjL-TjVCi5g6jZcgyUwA_nTqN55n9";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
