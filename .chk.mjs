import { createClient } from "@supabase/supabase-js";
const u=process.env.NEXT_PUBLIC_SUPABASE_URL, a=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
console.log("url host:", new URL(u).host, "anon len:", a?.length);
const c=createClient(u,a,{auth:{persistSession:false}});
const r=await c.auth.signInWithPassword({email:"demo_ceo@probuild.local",password:process.env.DEMO_SEED_PASSWORD});
console.log("signin:", r.error ? r.error.status+" "+r.error.message : "OK");
const s=createClient(u,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
const l=await s.auth.admin.listUsers({perPage:50});
console.log("users:", l.error?l.error.message:l.data.users.map(x=>x.email).join(", "));
