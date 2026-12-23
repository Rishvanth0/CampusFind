export type CampusRole = "student" | "faculty_admin";

export function isStudentEmail(email: string) {
  return /^[^@\s]+@student\.ac\.in$/i.test(email);
}

export function portal(role: CampusRole) {
  return role === "faculty_admin" ? "/faculty" : "/student";
}

export type CampusUser = {
  id: string;
  name: string;
  email: string;
  role: CampusRole;
  phone: string;
  department: string;
  campusId: string;
  photo?: string;
};

export function roleLabel(role: CampusRole) {
  return role === "faculty_admin" ? "Faculty administrator" : "Student";
}
