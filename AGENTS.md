# AGENTS.md — Camagru | 42 Málaga

## 1. Project Context

This project is Camagru, part of the 42 School curriculum at 42 Málaga, Spain.

The project is evaluated by human peers. Code readability, technical understanding, security, functionality, and strict compliance with the official subject are essential.

The goal is not only to deliver a working application but also to ensure that the student can understand, explain, and defend every implementation decision.

## 2. Official Subject — Source of Truth

Before making any architectural decision or modifying the application:

- Locate and read the complete official subject PDF.
- Extract all mandatory requirements, restrictions, and bonus requirements.
- Inspect the evaluation sheet if available.
- Compare the current implementation against the subject.
- Maintain a requirements compliance checklist in `CHECKLIST.md`.

The official subject takes precedence over architectural preferences and general development practices.

Never invent, assume, or reinterpret subject requirements without justification.

If the subject is missing, report it explicitly.

## 3. Mandatory Technical Restrictions

### Server Side

- Any server-side programming language is permitted, provided every function used has an equivalent in the PHP standard library.
- Verify and document PHP standard library equivalents.
- Do not use unauthorized frameworks, micro-frameworks, or third-party libraries.
- Verify dependency compliance before introducing any dependency.
- Any web server permitted by the subject may be used.
- Do not introduce technologies merely to improve the appearance of the technology stack.

### Client Side

- Use HTML, CSS, and vanilla JavaScript.
- Do not introduce unauthorized JavaScript libraries or frameworks.
- CSS frameworks are permitted only when they do not depend on forbidden JavaScript.
- Ensure compatibility with Firefox 41+ and Chrome 46+.
- Verify browser compatibility before using modern JavaScript syntax, CSS features, or browser APIs.
- Avoid relying on unsupported browser features without compatible fallbacks.

### Containerization

- Provide up-to-date Docker containerization.
- Use maintained and explicitly versioned base images.
- Provide a reproducible installation and startup process.
- Avoid unnecessary containers and dependencies.
- Persist required application data.
- Keep secrets outside Docker images and source control.
- Verify the application from a clean environment.

## 4. Zero-Error Policy

The application must produce no unexpected errors, warnings, or application log messages in either server-side or client-side consoles during normal operation.

The only explicitly tolerated exception concerns `getUserMedia()` errors related to the lack of HTTPS, as described in the subject.

- Inspect browser developer consoles.
- Inspect server and container logs.
- Remove debugging statements.
- Resolve JavaScript exceptions.
- Resolve backend warnings and notices.
- Handle failed HTTP requests appropriately.
- Handle invalid user input gracefully.
- Do not suppress legitimate errors merely to pass evaluation.
- Preserve appropriate security and operational diagnostics without violating subject requirements.

## 5. Functional Requirements

Verify the exact requirements against the official subject before implementation.

### User Management

- User registration.
- Secure password storage.
- Email verification.
- Login and logout.
- Password recovery.
- Account information updates.
- Secure session management.
- Notification preferences.

### Gallery

- Public image gallery.
- Image pagination.
- Image details.
- Likes and comments.
- Appropriate authentication restrictions.
- Comment notification emails.
- Correct image ordering.

### Image Editing

- Webcam access.
- Local image upload when required.
- Overlay and filter selection.
- Server-side image composition.
- Image preview.
- Image saving.
- Image deletion.
- Ownership verification.
- Correct handling of camera permissions and unavailable webcams.

### User Experience

- Responsive layouts.
- Clear navigation.
- Accessible forms.
- Explicit validation feedback.
- Consistent visual design.
- Appropriate mobile behavior.

Do not consider a feature complete until its behavior has been tested.

## 6. Security Requirements

Security is mandatory and must be considered throughout development.

Verify protection against:

- SQL injection.
- Cross-site scripting (XSS).
- Cross-site request forgery (CSRF).
- Broken authentication.
- Session fixation and hijacking.
- Unauthorized resource access (IDOR).
- Path traversal.
- Malicious file uploads.
- MIME type spoofing.
- Arbitrary file execution.
- Password brute-force attacks.
- Account enumeration.
- Email injection.
- Open redirects.
- Sensitive information disclosure.
- Unsafe password reset mechanisms.

Additional rules:

- Use prepared database statements.
- Hash passwords using secure password hashing functions.
- Never store plaintext passwords.
- Escape untrusted output according to its context.
- Validate all input on the server side.
- Never trust client-side validation alone.
- Verify resource ownership before modification or deletion.
- Use cryptographically secure tokens.
- Ensure verification and password reset tokens expire and cannot be reused.
- Configure session cookies securely.
- Regenerate session identifiers after authentication.
- Enforce upload size and image dimension limits.
- Validate actual uploaded image content.
- Prevent uploaded files from being executed.
- Never expose secrets or database credentials.
- Consider user privacy and data minimization.

Never weaken security to simplify implementation or satisfy a test.

## 7. Code Quality

The code must be clean, readable, maintainable, and understandable by a 42 student.

Follow:

- KISS
- DRY
- YAGNI
- Separation of concerns
- Consistent naming conventions
- Explicit error handling

Requirements:

- Use meaningful variable and function names.
- Keep functions focused on a single responsibility.
- Avoid unnecessary abstractions.
- Avoid duplicated logic.
- Remove dead code and unused imports.
- Keep formatting consistent.
- Comment complex algorithms and non-obvious decisions.
- Document public interfaces where appropriate.
- Explain why a decision was made rather than repeating what the code does.
- Avoid excessive or AI-generated filler comments.
- Keep the architecture simple enough to explain during peer evaluation.

Do not perform unrelated refactoring.

## 8. Testing Strategy

Test every mandatory feature, not only the

## 9. language


i spoeak french but evry files and function must be in english