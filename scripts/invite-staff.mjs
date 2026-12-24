// Convida alguém para a equipe: npm run admin:invite -- email "Nome" admin|operations|finance
import { createClient } from "@supabase/supabase-js";
const [email, full_name, role] = process.argv.slice(2);
if (!email || !full_name || !["admin", "operations", "finance"].includes(role)) {
  console.error('Uso: npm run admin:invite -- email "Nome" admin|operations|finance');
  process.exit(1);
}
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const { data, error } = await db.auth.admin.inviteUserByEmail(email, { data: { full_name } });
if (error) throw error;
const { error: roleError } = await db.from("staff_roles").insert({ user_id: data.user.id, role });
if (roleError) throw roleError;
console.log(`Convite enviado para ${email}.`);
