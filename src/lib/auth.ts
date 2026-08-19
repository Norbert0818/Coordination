export type UserRole =
  | "admin"
  | "angel"
  | "coordinator"
  | "staff"
  | "driver";

export function getRoleHome(role: UserRole): string {
  switch (role) {
    case "admin":
      return "/admin";

    case "angel":
      return "/angel";

    case "coordinator":
      return "/coordinator";

    case "staff":
      return "/staff";

    case "driver":
      return "/driver";
  }
}