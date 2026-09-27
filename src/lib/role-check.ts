/** Checks a role by reading the caller's own user_roles rows (RLS: "roles read own"). */
export async function userHasRole(supabase: any, userId: string, role: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", role)
    .limit(1);
  if (error) console.error("userHasRole", error);
  return Array.isArray(data) && data.length > 0;
}
