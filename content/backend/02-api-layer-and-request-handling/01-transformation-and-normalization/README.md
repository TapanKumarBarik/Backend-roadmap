# Module 01: Transformation and Normalization

<!-- hero: hld -->
**Track 02: API Layer & Request Handling · Lesson 2 of 11** · Prerequisites: Validation fundamentals (`00-validation-fundamentals`)

> [!sixty]
> 1. **Normalize before you validate.** Trimming whitespace, lowercasing emails, and canonicalizing formats must happen *before* length or uniqueness checks—otherwise `"  alice  "` fails `max_length` or `"      "` passes `min_length`.
> 2. **Case-sensitive byte indexes cause duplicate accounts.** Storing `Sarah@example.com` and `sarah@example.com` verbatim creates split identities in PostgreSQL `VARCHAR` unique indexes; always lowercase emails and add a `LOWER(email)` unique index or `CITEXT`.
> 3. **Use NFKC Unicode normalization to block homoglyph spoofs.** Visually identical characters like Cyrillic `а` (`U+0430`) vs. Latin `a` (`U+0061`) can bypass naive lookups unless normalized with `NFKC`.
> 4. **Canonicalize phones, timestamps, and money at the edge.** Store phones in E.164 (`+14155550199`), timestamps in UTC ISO 8601 (`Z`), and currency in integer minor units (cents/micros) to avoid IEEE 754 float drift.
> 5. **Parameterize SQL instead of blacklist-sanitizing.** Stripping quotes (`'`) corrupts names like `"O'Connor"` and is trivially bypassed; prepared statements isolate data from SQL syntax mathematically.

## Roadmap

Raw user input arrives with inconsistent casing, stray whitespace, regional phone punctuation, and floating-point decimals that silently corrupt databases if stored verbatim.

After this lecture you will be able to:
- Order ingestion pipelines correctly: clean/coerce/normalize first, validate second, store third.
- Prevent duplicate-account lockouts and Unicode homoglyph spoofs using lowercasing, `NFKC`, and `LOWER(email)` database indexes.
- Canonicalize phone numbers (E.164), timestamps (UTC ISO 8601), and monetary amounts (integer cents).
- Replace fragile string-stripping sanitization with parameterized SQL queries.

> [!key]
> Always normalize to a single canonical representation before running validation or database lookups—and use prepared statements rather than character-stripping to prevent SQL injection.

## Why This Matters

Validation (Module 00) answers: *"Is this data acceptable?"* 
Transformation and Normalization answer: **"The data is acceptable, but is it in the single canonical format our database, search indexes, and business logic require?"**

Skipping normalization is the root cause of subtle, destructive data bugs:
* **The Duplicate Identity Disaster:** A user registers as `Alex@Company.com`. Later, they log in as `alex@company.com`. If stored verbatim, your system creates two separate user accounts with conflicting states, broken billing records, and failed password resets.
* **Invisible Whitespace Failures:** Mobile autocorrect and copy-paste frequently append trailing whitespace (`"  alice@corp.com  "`). Without edge trimming, hash comparisons, uniqueness indexes, and foreign keys fail.
* **Security & Injection Defense:** Sanitization prepares data for safe storage and display, while **parameterization (prepared statements)** mathematically prevents untrusted strings from executing as SQL or shell code.

> [!TIP]
> **The Golden Rule:** Always **normalize before you validate**, and validate before you store. Trim whitespace, lowercase emails, canonicalize phone numbers to E.164 (`+14155552671`), and convert all incoming timestamps to UTC ISO 8601.

---

## The Mental Model: The Ingestion & Transformation Pipeline

```mermaid
flowchart LR
    subgraph S1["1. Clean & Coerce"]
        direction TB
        Raw(["'  Ada@Example.COM  '"]) --> T1["Type Coercion & Trim\n+ NFKC Unicode Norm"]
    end
    subgraph S2["2. Validate & Store"]
        direction TB
        T2["Schema Validation\n(Length & Format)"] --> T3["Parameterized SQL\n(Safe DTO Storage)"]
    end
    S1 --> S2

    style S1 fill:#fef3c7,stroke:#f59e0b,stroke-width:2px
    style S2 fill:#dcfce7,stroke:#22c55e,stroke-width:2px
```

> [!model]
> Think of normalization like **standardizing shipping labels at a sorting hub**: before checking whether a package weight or zip code is valid, you strip stray tape, convert all addresses to uppercase, and translate weights into grams so every downstream scanner reads the exact same format.

> [!pitfall]
> **Validating before trimming or storing IEEE 754 floats for money.** Validating length before `.trim()` lets 6 spaces pass `min_length=5` and then collapse to `""`, while storing `$19.99` as a binary float produces `21.389300000000002` after tax.

---

## 1. Quick Reference: Canonical Data Formats Matrix

| Data Type | Raw Input Example | Canonical Target Format | Production Standard |
| :--- | :--- | :--- | :--- |
| **Email Address** | `"  Alice@Domain.COM  "` | `alice@domain.com` | Lowercased, trimmed whitespace. |
| **Phone Number** | `"(415) 555-0199"` | `+14155550199` | **E.164 standard** (Mandatory for Twilio / SMS APIs). |
| **Usernames** | `"  Cool_Coder  "` | `cool_coder` | Trimmed, lowercase (if case-insensitive). |
| **Names / Titles** | `"John   Doe"` | `John Doe` | Trimmed, multiple internal spaces collapsed to single space. |
| **Timestamps** | `"07/24/2026 3:30 PM EST"` | `2026-07-24T19:30:00Z` | **ISO 8601 / RFC 3339 in UTC**. |
| **Monetary Amounts**| `"$19.99"` | `1999` | Converted to integer **cents/micros** (avoids floating point errors). |

---

## 2. Production War Story: The Duplicate Account & Password Reset Lockout

```mermaid
sequenceDiagram
    actor User
    participant API as Auth API
    participant DB as Users DB

    User->>API: iOS: "Sarah@example.com"
    API->>DB: INSERT "Sarah@..." (ID 101)
    User->>API: Web: "sarah@example.com"
    API->>DB: SELECT "sarah@..." -> 0 rows
    API->>DB: INSERT "sarah@..." (ID 202)
    Note over User,DB: Duplicate! Reset locks out iOS
```

### The Incident
A subscription streaming service reported a surging influx of angry customer support tickets. Long-time users reported that after requesting a password reset on their laptops, their mobile phone applications logged them out and reported "Invalid Credentials." Furthermore, their subscription history was completely missing.

### The Root Cause
The backend authentication service accepted email strings verbatim without normalising case:
* The mobile application registered the user as `Sarah@example.com` (iOS keyboard capitalized the first letter).
* The web portal registered the user as `sarah@example.com`.
* In PostgreSQL, the standard `VARCHAR` `UNIQUE` index enforces byte-for-byte uniqueness. Because `'S' != 's'`, the database allowed two conflicting accounts for the same human. Password resets updated the newer web account while leaving the older subscription account untouched.

### The Fix
1. **Normalize at the edge:** Force `email.strip().lower()` in the DTO transformation layer.
2. **Database Hardening:** Use the PostgreSQL `CITEXT` (case-insensitive text) data type or create a functional index:
```sql
CREATE UNIQUE INDEX idx_users_email_lower ON users (LOWER(email));
```

---

## 3. Production War Story: The Unicode Homoglyph Admin Spoof

```mermaid
sequenceDiagram
    actor Attacker
    participant API as Auth API
    participant DB as User DB

    Note over Attacker: Uses Cyrillic 'а' (U+0430)
    Attacker->>API: POST /register ("аdmin@co.com")
    API->>DB: Lookup "admin@co.com" (Latin)
    Note over DB: Bytes differ -> No match!
    API->>DB: INSERT "аdmin@co.com"
    Note over Attacker: Spoofs admin@co.com visually!
```

### The Solution: Unicode Normalization (NFKC)
Unicode allows identical visual characters to be represented by completely different binary code points (homoglyphs). 
By applying **NFKC (Normalization Form KC - Compatibility Decomposition followed by Canonical Composition)**, visually and semantically equivalent Unicode characters are mapped to a standardized single byte sequence:
```python
import unicodedata
normalized_str = unicodedata.normalize('NFKC', raw_input)
```

---

## 4. Multi-Language Implementation: Production Transformation Pipelines

### Go (`net/http` & Custom Normalization)
```go
package main

import (
	"encoding/json"
	"net/http"
	"regexp"
	"strings"
	"golang.org/x/text/unicode/norm"
)

var phoneRegex = regexp.MustCompile(`\D`)

type UserRegistrationDTO struct {
	Email    string `json:"email"`
	FullName string `json:"full_name"`
	Phone    string `json:"phone"`
}

// Normalize modifies the DTO in-place to enforce canonical storage
func (u *UserRegistrationDTO) Normalize() {
	// 1. Email: Trim and lowercase
	u.Email = strings.ToLower(strings.TrimSpace(u.Email))

	// 2. Full Name: Unicode NFKC + Collapse multiple internal spaces
	u.FullName = norm.NFKC.String(strings.TrimSpace(u.FullName))
	spaceRegex := regexp.MustCompile(`\s+`)
	u.FullName = spaceRegex.ReplaceAllString(u.FullName, " ")

	// 3. Phone: Strip non-digits and standardize to E.164 (US example)
	digits := phoneRegex.ReplaceAllString(u.Phone, "")
	if len(digits) == 10 {
		u.Phone = "+1" + digits
	} else if len(digits) == 11 && strings.HasPrefix(digits, "1") {
		u.Phone = "+" + digits
	}
}

func registerHandler(w http.ResponseWriter, r *http.Request) {
	var dto UserRegistrationDTO
	if err := json.NewDecoder(r.Body).Decode(&dto); err != nil {
		http.Error(w, `{"error":"Invalid JSON"}`, http.StatusBadRequest)
		return
	}

	// Execute normalization pipeline before validation
	dto.Normalize()

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(dto)
}
```

### Node.js / TypeScript (Zod Transform Pipeline)
```typescript
import express, { Request, Response } from 'express';
import { z } from 'zod';

const app = express();
app.use(express.json());

// Zod pipeline: Normalize BEFORE validating length
const UserSignupSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Invalid email address format'),

  fullName: z
    .string()
    .trim()
    .transform((val) => val.normalize('NFKC').replace(/\s+/g, ' '))
    .refine((val) => val.length >= 2, { message: 'Name must be at least 2 characters' }),

  phone: z
    .string()
    .transform((val) => val.replace(/\D/g, '')) // Strip formatting (555) 123-4567 -> 5551234567
    .transform((digits) => (digits.length === 10 ? `+1${digits}` : `+${digits}`))
    .refine((val) => /^\+[1-9]\d{1,14}$/.test(val), { message: 'Invalid E.164 phone format' }),
});

app.post('/api/signup', (req: Request, res: Response) => {
  const result = UserSignupSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(422).json({ errors: result.error.errors });
  }

  // Guaranteed canonical data: email is lowercase, phone is +1..., name has no extra spaces
  res.status(200).json({ canonicalUser: result.data });
});
```

### Python (FastAPI with Pydantic v2 `field_validator(mode='before')`)
```python
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, EmailStr, field_validator
import re
import unicodedata

app = FastAPI()

class UserRegistration(BaseModel):
    email: EmailStr
    full_name: str
    phone: str

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        if isinstance(v, str):
            return v.strip().lower()
        return v

    @field_validator("full_name", mode="before")
    @classmethod
    def normalize_name(cls, v: str) -> str:
        if isinstance(v, str):
            # NFKC Unicode normalization and internal space collapsing
            clean = unicodedata.normalize("NFKC", v.strip())
            return re.sub(r"\s+", " ", clean)
        return v

    @field_validator("phone", mode="before")
    @classmethod
    def normalize_phone(cls, v: str) -> str:
        if isinstance(v, str):
            digits = re.sub(r"\D", "", v)
            if len(digits) == 10:
                return f"+1{digits}"
            elif len(digits) > 10:
                return f"+{digits}"
        raise ValueError("Phone number must contain at least 10 valid digits")

@app.post("/signup")
def signup(user: UserRegistration):
    return {"message": "User registered", "data": user.model_dump()}
```

---

## 5. Practical Hands-On Exercises

### Exercise 1: Witness Normalization of Dirty Input
Send a dirty payload with trailing spaces, uppercase characters, and unstructured phone numbers:

```bash
curl -s -X POST http://localhost:8000/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "   ALAN.TURING@Bletchley.ORG   ",
    "full_name": "Alan    Mathison   Turing  ",
    "phone": "(555) 234-5678"
  }' | jq .
```

**Expected Canonical Response:**
```json
{
  "message": "User registered",
  "data": {
    "email": "alan.turing@bletchley.org",
    "full_name": "Alan Mathison Turing",
    "phone": "+15552345678"
  }
}
```

---

## 6. Operational Validation Checkpoint

<details>
<summary><strong>Question 1: The Pipeline Ordering Rule</strong></summary>

**Scenario:** A developer implements validation and transformation in this order:
1. Validate string length: `len(raw_input) <= 20`
2. Trim whitespace: `raw_input.strip()`

A user submits `"  valid_username    "` (19 characters with whitespace, but 14 characters trimmed). What goes wrong, and how must the pipeline be structured?

**Answer:**
**The request is rejected unnecessarily or fails boundary guarantees.**

If you validate **before** trimming, a string with harmless padding whitespace might exceed length bounds and fail validation. Conversely, if an endpoint requires `min_length = 5`, a string of 6 spaces `"      "` would pass length validation, only to be trimmed to `""` (empty string) afterward, corrupting the database with empty records.

**The Golden Rule:** Always **normalize first** (trim, lowercase, unicode normalize), and then validate the canonical output.
</details>

<details>
<summary><strong>Question 2: Sanitization vs. SQL Parameterization</strong></summary>

**Scenario:** A junior developer attempts to prevent SQL injection by writing a custom sanitization function that strips single quotes (`'`) from user input before concatenating it into a SQL query:
```python
clean_name = raw_name.replace("'", "")
db.execute(f"SELECT * FROM users WHERE name = '{clean_name}'")
```
Why is this an architectural antipattern, and what is the only correct solution?

**Answer:**
**Blacklist sanitization is notoriously fragile and vulnerable to bypasses.**

Attackers can use backslashes (`\`), alternate encodings, or numeric injection points (where quotes were never needed, e.g. `WHERE id = {clean_input}`) to execute arbitrary SQL. 

Furthermore, stripping quotes corrupts legitimate names like `"O'Connor"`. 

The only production solution is **SQL Parameterization (Prepared Statements)**:
```python
db.execute("SELECT * FROM users WHERE name = %s", (raw_name,))
```
In a prepared statement, the database treats the user input strictly as literal data, mathematically isolating it from the SQL parsing engine regardless of what characters it contains.
</details>

<details>
<summary><strong>Question 3: Financial Precision & Float Serialization</strong></summary>

**Scenario:** An e-commerce API accepts product prices as floats:
`{"price": 19.99}`
In the backend, adding tax yields:
`19.99 * 1.07 = 21.389300000000002`

How should currency amounts be transformed and stored to prevent rounding errors?

**Answer:**
**Currency should always be converted and stored as integer cents / micros.**

Floating-point numbers (IEEE 754) cannot represent base-10 decimals precisely, resulting in rounding discrepancies that accumulate over millions of financial transactions. 

The API layer should transform monetary amounts into integer minor units (e.g. `$19.99` $\rightarrow$ `1999` cents) or utilize arbitrary-precision decimal types (such as `BigDecimal` in Java or Python's `Decimal`), completely avoiding standard floating-point arithmetic.
</details>

---

> [!cheatsheet] Transformation & Normalization — Master Cheat Sheet
> ### 1. Pipeline Order
> - **Clean & Coerce → Normalize (`trim`, `lower`, `NFKC`) → Validate Schema → Parameterized DB Write.**
>
> ### 2. Canonical Formats
> - **Emails:** `strip().lower()` + DB `UNIQUE INDEX ON users (LOWER(email))` or `CITEXT`.
> - **Phones:** E.164 (`+14155550199`).
> - **Timestamps:** UTC ISO 8601 / RFC 3339 (`2026-07-24T19:30:00Z`).
> - **Money:** Integer minor units (cents/micros) or `Decimal`—never binary `float`.
>
> ### 3. Production Checklist
> - [ ] Normalization runs `mode="before"` / `.transform()` prior to length & format validation
> - [ ] Names/titles apply `NFKC` Unicode normalization and collapse internal `\s+`
> - [ ] Database enforces case-insensitive uniqueness on normalized emails
> - [ ] All SQL queries use parameterized placeholders (`$1`, `%s`), never string interpolation

---

## Interview questions

> [!interview]
> **Why must normalization happen *before* schema validation rather than after?**  
> If you validate before trimming, harmless leading/trailing spaces can trigger false `max_length` rejections, while a string of spaces like `"      "` can pass `min_length = 5` and then be trimmed down to an empty string `""`, corrupting your database. Normalizing first ensures validation checks the exact canonical value that will be stored.

> [!interview]
> **A user signed up on iOS with `Sarah@example.com` and later tried to reset her password on web using `sarah@example.com`, creating a duplicate account. Why did PostgreSQL allow this and how do you fix it?**  
> Standard `VARCHAR` `UNIQUE` indexes in PostgreSQL are byte-for-byte case-sensitive, so `'S'` and `'s'` are treated as distinct keys. Fix it at both layers: normalize emails with `strip().lower()` in the API DTO layer, and enforce case-insensitive uniqueness in PostgreSQL using `CITEXT` or `CREATE UNIQUE INDEX idx_users_email_lower ON users (LOWER(email))`.

> [!interview]
> **Why is stripping single quotes (`'`) an antipattern for preventing SQL injection?**  
> Blacklist sanitization corrupts legitimate user data like `"O'Connor"` and fails against numeric injection points (`WHERE id = {input}`) or alternative encodings. Parameterized queries (prepared statements) keep SQL structure and user data strictly separated in the database protocol, making injection mathematically impossible.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Transformation & Normalization Quiz](/practice/quiz/backend-api-transformation-and-normalization/).

<details>
<summary><strong>1. In what order should transformation/normalization and validation run in an API pipeline?</strong></summary>

Normalize first (trim, lowercase, Unicode `NFKC`, format canonicalization), then validate the canonical value, then persist via parameterized queries.
</details>

<details>
<summary><strong>2. What canonical standard should phone numbers be normalized to before storage or SMS dispatch?</strong></summary>

E.164 format (e.g., `+14155550199`), stripping parentheses, dashes, and spaces while preserving the `+` country code.
</details>

<details>
<summary><strong>3. What security vulnerability does Unicode NFKC normalization help prevent?</strong></summary>

Homoglyph spoofing attacks, where visually identical characters from different scripts (such as Cyrillic `а` `U+0430` vs. Latin `a` `U+0061`) bypass string-equality checks.
</details>

<details>
<summary><strong>4. Why should monetary values never be stored or multiplied as standard IEEE 754 floats?</strong></summary>

Binary floating-point numbers cannot represent base-10 decimals accurately (e.g., `19.99 * 1.07 = 21.389300000000002`), causing cumulative rounding errors. Use integer cents/micros or `Decimal`.
</details>

<details>
<summary><strong>5. How do you enforce case-insensitive email uniqueness at the PostgreSQL layer?</strong></summary>

Use the `CITEXT` column type or a functional unique index: `CREATE UNIQUE INDEX idx_users_email_lower ON users (LOWER(email));`.
</details>

<details>
<summary><strong>6. What is the only reliable defense against SQL injection when storing normalized user strings?</strong></summary>

Parameterized queries / prepared statements, where user input is bound as literal data rather than concatenated into SQL text.
</details>

---

## Next Step

Now that you have mastered data transformation, string canonicalization, and parameterization, proceed to **[02-complex-validation-logic](../02-complex-validation-logic/README.md)** to master cross-field validation, conditional schemas, state-dependent constraints, and database uniqueness checks.
