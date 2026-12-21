/**
 * Registers every Mongoose model.
 *
 * Serverless routes are bundled and cold-started independently, so a route
 * that populates a ref (for example Project.studentId -> "User") cannot rely
 * on some other route having imported that model first. Without registration
 * Mongoose throws MissingSchemaError at runtime. Importing this module from
 * the database entry point guarantees every ref target exists before any
 * query runs.
 */
import "./Academic";
import "./Admissions";
import "./Assignments";
import "./Attendance";
import "./AttendanceEnterprise";
import "./AttendanceEvents";
import "./AttendancePolicy";
import "./AttendanceSession";
import "./AuditLog";
import "./CmsMedia";
import "./Communication";
import "./Identity";
import "./InventoryOperations";
import "./PasswordReset";
import "./Permission";
import "./ProjectsCertificates";
import "./Quizzes";
import "./Session";
import "./User";
