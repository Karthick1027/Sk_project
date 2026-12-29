// =====================================================
// SK BRIDAL STUDIO - WORKSHOP REGISTRATION SYSTEM
// Google Sheets + AUTOMATIC Payment Verification + WhatsApp Confirmation
// =====================================================

const CONFIG = {
  SPREADSHEET_ID: "1TdrQD7sq_uRgLkPoKwubH23QJY-reCejaNTVgvr3ows",
  SHEET_NAME: "Form Responses 1",
  FIRST_DATA_ROW: 2,
  PAYMENT_AMOUNT: 50000,
  CURRENCY: "INR",
  BACKEND_VERSION: "workshop-auto-verify-v8-bridal-advances",

  // Registration columns
  COURSE_COL: 15,          // O
  NAME_COL: 2,             // B
  EMAIL_COL: 8,            // H
  PHONE_COL: 3,            // C
  CITY_COL: 9,             // I
  GENDER_COL: 4,           // D
  MAIN_GOAL_COL: 5,        // E
  QUESTION_COL: 6,         // F
  EXPERIENCE_COL: 7,       // G
  PAYMENT_SCREENSHOT_COL: 11, // K

  // Payment automation columns
  PAYMENT_ID_COL: 16,      // P
  ORDER_ID_COL: 17,        // Q
  ADVANCE_COL: 18,         // R
  PAYMENT_COL: 12,         // L
  CONFIRMATION_COL: 13,    // M
  WHATSAPP_LINK_COL: 14    // N
};

const COURSE_FEES = {
  "2-Day Online Live Demo Workshop": 3999,
  "15-Day Bridal Makeup Masterclass": 29999,
  "30-Day Professional Bridal Makeup Masterclass": 49999
};
const COURSE_ADVANCES = {
  "2-Day Online Live Demo Workshop": 500,
  "15-Day Bridal Makeup Masterclass": 5000,
  "30-Day Professional Bridal Makeup Masterclass": 10000
};

const ALLOWED_COURSES = [
  "2-Day Online Live Demo Workshop", "15-Day Bridal Makeup Masterclass", "30-Day Professional Bridal Makeup Masterclass"
];
// Keep existing saved registrations verifiable without offering these for new orders.
const LEGACY_SAVED_COURSES = [
  "Full 2-day masterclass", "Muhurtham Look (Day 1)", "Reception Look (Day 2)"
];

function validateRegistration_(data, allowLegacySavedCourse) {
  data = data && typeof data === "object" && !Array.isArray(data) ? data : {};

  // Accept the field names used by both the current website and older form versions.
  const normalized = {
    name: data.name || data.fullName || "",
    email: data.email || data.emailAddress || "",
    phone: data.phone || data.whatsapp || data.whatsappNumber || data.contact || "",
    gender: data.gender || "",
    goal: data.goal || data.mainGoal || data.main_goal || "",
    question: data.question || data.comments || data.additionalComments || "",
    experience: data.experience || data.currentExperience || data.makeupExperience || "",
    city: data.city || data.location || data.cityLocation || "",
    course: data.course || data.selectedCourse || "",
    paymentScreenshot: data.paymentScreenshot || data.paymentProofUrl || ""
  };

  const limits = {
    name: 100, email: 150, gender: 50, goal: 500, question: 1000,
    experience: 150, city: 100, course: 150, paymentScreenshot: 1000
  };
  const registration = {};
  const fields = {};

  Object.keys(limits).forEach(function(field) {
    registration[field] = String(normalized[field] == null ? "" : normalized[field]).trim();
    if (registration[field].length > limits[field]) {
      fields[field] = "Please use " + limits[field] + " characters or fewer.";
    }
  });

  registration.email = registration.email.toLowerCase();
  registration.phone = String(normalized.phone || "").replace(/\D/g, "");

  if (registration.phone.length === 10) {
    registration.phone = "91" + registration.phone;
  } else if (registration.phone.length === 11 && registration.phone.charAt(0) === "0") {
    registration.phone = "91" + registration.phone.substring(1);
  }

  ["name", "phone", "email", "gender", "experience", "goal", "course"].forEach(function(field) {
    if (!registration[field]) fields[field] = "This field is required.";
  });

  if (registration.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(registration.email)) {
    fields.email = "Please enter a valid email address.";
  }
  if (!/^91[6-9][0-9]{9}$/.test(registration.phone)) {
    fields.phone = "Enter a valid Indian WhatsApp number.";
  }
  if (ALLOWED_COURSES.indexOf(registration.course) === -1 && !(allowLegacySavedCourse === true && LEGACY_SAVED_COURSES.indexOf(registration.course) !== -1)) {
    fields.course = "Please select one of the available courses.";
  }
  if (registration.gender && ["Female", "Male", "Prefer not to say"].indexOf(registration.gender) === -1) {
    fields.gender = "Please select a valid gender.";
  }

  if (Object.keys(fields).length) {
    const error = new Error("Please correct the highlighted registration fields.");
    error.code = "VALIDATION_ERROR";
    error.fields = fields;
    throw error;
  }

  return registration;
}

const HEADERS = [
  "Timestamp",
  "Full Name",
  "Contact/WhatsApp No.",
  "Gender",
  "What is your main goal for joining this course?",
  "Any additional comments or suggestions?",
  "What is your current makeup experience?",
  "Email Address",
  "City / Location",
  "Score",
  "Please share a screenshot of your payment confirmation to secure your seat.",
  "Payment Status",
  "Confirmation Sent",
  "WhatsApp Link",
  "Course",
  "Razorpay Payment ID",
  "Razorpay Order ID",
  "Advance Paid (INR)"
];


// =====================================================
// 1. GET GOOGLE SHEET
// =====================================================

function getExistingResponseSheet_() {
  const sheet = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID).getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) throw backendError_("SHEET_NOT_FOUND", 'The existing "Form Responses 1" tab was not found. No new tab was created.');
  return sheet;
}

function getResponseSheet_() {
  const sheet = getExistingResponseSheet_();
  const columns = sheet.getMaxColumns();
  if (columns < 18) sheet.insertColumnsAfter(columns, 18 - columns);

  // Google Forms owns A-K. The website automation owns L-R.
  // Repair only the automation headers; never alter the Google Form columns.
  const automationHeaders = HEADERS.slice(11, 18);
  sheet.getRange(1, 12, 1, 7).setValues([automationHeaders]);
  SpreadsheetApp.flush();

  return sheet;
}

function backendError_(code, message, fields) {
  const error = new Error(message);
  error.code = code;
  if (fields) error.fields = fields;
  return error;
}

function doPost(event) {
  try {
    if (!event || !event.postData || !event.postData.contents) {
      throw backendError_("INVALID_REQUEST", "Request data is missing.");
    }

    const request = JSON.parse(event.postData.contents);

    if (!request || typeof request !== "object" || Array.isArray(request)) {
      throw backendError_("INVALID_REQUEST", "Request data is invalid.");
    }

    const action = String(request.action || request.type || "").trim().toLowerCase();
    console.log("Workshop request action: " + action);

    if (action === "bridal_payment_link_status") return jsonResponse(bridalPaymentLinkStatus_());
    if (action === "create_bridal_checkout") return jsonResponse(createBridalCheckout_(request));
    if (action === "verify_bridal_checkout") return jsonResponse(verifyBridalCheckout_(request));
    if (action === "create_bridal_payment_link") return jsonResponse(createBridalPaymentLink_(request));
    if (action === "check_bridal_availability") return jsonResponse(checkBridalAvailability_(request));
    if (action === "create_bridal_order") return jsonResponse(createBridalOrder_(request));
    if (action === "verify_bridal_payment") return jsonResponse(verifyBridalPayment_(request));

    if (action === "create_order" || action === "createworkshoporder") {
      const result = createWorkshopOrder_(request.registration, request.amount, request.paymentProof);
      console.log("Razorpay order created successfully.");
      return jsonResponse(result);
    }

    if (action === "verify_payment" || action === "verifyworkshoppayment") {
      const result = verifyWorkshopPayment_(request);
      console.log("Workshop payment verification result: " + JSON.stringify(result));
      return jsonResponse(result);
    }

    throw backendError_("UNKNOWN_ACTION", "Unknown registration action.");

  } catch (error) {
    console.error(
      "Workshop backend error: " +
      (error.code || "REQUEST_FAILED") +
      " - " +
      "Request rejected"
    );

    return jsonResponse({
      ok: false,
      error: error.code ? String(error.message) : "The registration server could not complete this request. Contact SK Bridal Studio; do not pay again if charged.",
      code: error.code || "REQUEST_FAILED",
      fields: error.fields || undefined,
      verified: error.verified === true,
      paymentCaptured: error.paymentCaptured === true,
      saveCause: error.saveCause || undefined,
      saved: false
    });
  }
}

const BRIDAL_AVAILABILITY_CONFIG = {
  SPREADSHEET_ID: "1m5sE85VjltmUIaVyYMleLZ8Ai1UeFD3Gr4zZ33G0fwA",
  SHEET_ID: 0, // Confirmed gid from the booking spreadsheet URL; independent of tab name.
  SHEET_NAME: "Customer Booking Details",
  OCCASIONS: ["Muhurtham", "Reception", "Engagement", "Baby Shower", "Puberty Ceremony"],
  SESSIONS: ["Morning", "Evening", "Full Day"]
};

function checkBridalAvailability_(parameters) {
  const date = String(parameters.date || "").trim();
  const normalizedDate = bridalNormalizeAvailabilityDate_(date);
  const occasion = String(parameters.occasion || "").trim();
  const session = String(parameters.session || "").trim();
  if (!normalizedDate) return bridalAvailabilityError_(date, session, "Enter a valid date in DD/MM/YYYY or YYYY-MM-DD format.");
  if (BRIDAL_AVAILABILITY_CONFIG.OCCASIONS.indexOf(occasion) === -1) return bridalAvailabilityError_(date, session, "Choose a valid occasion.");
  if (BRIDAL_AVAILABILITY_CONFIG.SESSIONS.indexOf(session) === -1) return bridalAvailabilityError_(date, session, "Choose Morning, Evening or Full Day.");

  const lock = LockService.getScriptLock();
  let locked = false;
  const diagnostics = {
    phase: "lock",
    spreadsheetOpened: false,
    sheetFound: false,
    requiredColumnsAccessible: false
  };
  try {
    lock.waitLock(20000);
    locked = true;
    diagnostics.phase = "spreadsheet_open";
    const spreadsheet = SpreadsheetApp.openById(BRIDAL_AVAILABILITY_CONFIG.SPREADSHEET_ID);
    diagnostics.spreadsheetOpened = true;
    diagnostics.phase = "sheet_lookup";
    const sheet = spreadsheet.getSheetById(BRIDAL_AVAILABILITY_CONFIG.SHEET_ID);
    if (!sheet) throw new Error("Booking tab with gid=" + BRIDAL_AVAILABILITY_CONFIG.SHEET_ID + " not found.");
    diagnostics.sheetFound = true;
    diagnostics.phase = "required_column_access";
    if (sheet.getMaxColumns() < 17) throw new Error("Required bridal availability columns C-D, N, and P-Q are not present.");
    const rowCount = sheet.getLastRow() - 1;
    let booked = false;

    if (rowCount > 0) {
      const dateAndYear = sheet.getRange(2, 3, rowCount, 2).getValues();
      const confirmations = sheet.getRange(2, 14, rowCount, 1).getValues();
      const sessionAndStatus = sheet.getRange(2, 16, rowCount, 2).getValues();
      diagnostics.requiredColumnsAccessible = true;
      const timezone = spreadsheet.getSpreadsheetTimeZone();

      for (let index = 0; index < rowCount; index += 1) {
        const status = String(sessionAndStatus[index][1] || confirmations[index][0] || "").trim().toUpperCase();
        if (bridalSheetDate_(dateAndYear[index][0], dateAndYear[index][1], timezone) !== normalizedDate) continue;
        if (status === "CANCELLED" || status === "CANCELED") continue;

        const bookedSession = String(sessionAndStatus[index][0] || "").trim();
        if (!bookedSession || BRIDAL_AVAILABILITY_CONFIG.SESSIONS.indexOf(bookedSession) === -1) {
          booked = true;
          break;
        }
        if (session !== "Full Day" && bookedSession !== "Full Day" && bookedSession !== session) continue;
        booked = true;
        break;
      }
    } else {
      sheet.getRange(1, 3, 1, 2).getValues();
      sheet.getRange(1, 14, 1, 1).getValues();
      sheet.getRange(1, 16, 1, 2).getValues();
      diagnostics.requiredColumnsAccessible = true;
    }

    return {
      ok: true,
      available: !booked,
      status: booked ? "BOOKED" : "AVAILABLE",
      date: date,
      session: session
    };
  } catch (error) {
    console.error("Bridal availability lookup failed: " + JSON.stringify({
      message: String(error && error.message || error || "Unknown error"),
      stack: String(error && error.stack || "Stack trace unavailable."),
      phase: diagnostics.phase,
      spreadsheetId: BRIDAL_AVAILABILITY_CONFIG.SPREADSHEET_ID,
      sheetName: BRIDAL_AVAILABILITY_CONFIG.SHEET_NAME,
      sheetId: BRIDAL_AVAILABILITY_CONFIG.SHEET_ID,
      spreadsheetOpened: diagnostics.spreadsheetOpened,
      sheetFound: diagnostics.sheetFound,
      requiredColumnsAccessible: diagnostics.requiredColumnsAccessible
    }));
    return bridalAvailabilityError_(date, session, "Unable to check availability right now. Please try again.");
  } finally {
    if (locked) lock.releaseLock();
  }
}

function bridalAvailabilityError_(date, session, message) {
  return { ok: false, available: false, date: date, session: session, status: "ERROR", message: message };
}

function bridalIsIsoDate_(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parts = value.split("-").map(Number);
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return date.getUTCFullYear() === parts[0] && date.getUTCMonth() === parts[1] - 1 && date.getUTCDate() === parts[2];
}

function bridalNormalizeAvailabilityDate_(value) {
  if (bridalIsIsoDate_(value)) return value;
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (!match) return "";
  const normalized = match[3] + "-" + match[2] + "-" + match[1];
  return bridalIsIsoDate_(normalized) ? normalized : "";
}

function bridalSheetDate_(dateValue, yearValue, timezone) {
  let year;
  let month;
  let day;

  if (Object.prototype.toString.call(dateValue) === "[object Date]" && !isNaN(dateValue.getTime())) {
    const formatted = Utilities.formatDate(dateValue, timezone, "yyyy-MM-dd");
    const parts = formatted.split("-").map(Number);
    year = parts[0]; month = parts[1]; day = parts[2];
  } else {
    const text = String(dateValue == null ? "" : dateValue).trim();
    let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
    if (match) {
      year = Number(match[1]); month = Number(match[2]); day = Number(match[3]);
    } else {
      match = /^(\d{1,2})[/\.\-](\d{1,2})[/\.\-](\d{4})$/.exec(text);
      if (match) {
        const first = Number(match[1]);
        const second = Number(match[2]);
        month = first > 12 ? second : second > 12 ? first : second;
        day = first > 12 ? first : second > 12 ? second : first;
        year = Number(match[3]);
      } else {
        match = /^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/.exec(text);
        if (match) {
          const monthNames = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
          const monthName = match[1].toLowerCase();
          month = monthNames.findIndex(function(name) { return name === monthName || name.slice(0, 3) === monthName; }) + 1;
          day = Number(match[2]); year = Number(match[3]);
          if (!month) return "";
        } else {
          const parsed = new Date(text);
          if (isNaN(parsed.getTime())) return "";
          year = parsed.getFullYear(); month = parsed.getMonth() + 1; day = parsed.getDate();
        }
      }
    }
  }

  const registerYear = Number(yearValue);
  if (Number.isInteger(registerYear) && registerYear >= 1000 && registerYear <= 9999) year = registerYear;
  const normalized = String(year).padStart(4, "0") + "-" + String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0");
  return bridalIsIsoDate_(normalized) ? normalized : "";
}

function razorpayCredentials_() {
  const properties = PropertiesService.getScriptProperties();
  const keyId = properties.getProperty("RAZORPAY_KEY_ID");
  const secret = properties.getProperty("RAZORPAY_KEY_SECRET");
  if (!keyId || !secret) throw backendError_("CONFIG_ERROR", "Razorpay credentials are not configured in Apps Script Script Properties.");
  return { keyId: keyId, secret: secret };
}

function razorpayRequest_(path, method, payload) {
  const credentials = razorpayCredentials_();
  let response;
  let result;
  try {
    const options = {
      method: method || "get", contentType: "application/json", muteHttpExceptions: true,
      headers: { Authorization: "Basic " + Utilities.base64Encode(credentials.keyId + ":" + credentials.secret) }
    };
    if (payload !== undefined) options.payload = JSON.stringify(payload);
    response = UrlFetchApp.fetch("https://api.razorpay.com/v1" + path, options);
    result = JSON.parse(response.getContentText());
  } catch (_) {
    throw backendError_("RAZORPAY_API_ERROR", "The payment service is unavailable. Please retry; do not pay again if you were charged.");
  }
  if (response.getResponseCode() < 200 || response.getResponseCode() >= 300 || !result || typeof result !== "object") {
    console.error("Razorpay request failed", response.getResponseCode());
    throw backendError_("RAZORPAY_API_ERROR", "The payment service could not confirm this request. Please retry.");
  }
  return result;
}

function registrationHash_(registration) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(registration), Utilities.Charset.UTF_8)
    .map(function(byte) { return (byte & 255).toString(16).padStart(2, "0"); }).join("");
}

function createWorkshopOrder_(data, requestedAmount, paymentProof) {
  const registration = validateRegistration_(data);
  const amount = paymentAmountPaise_(requestedAmount, registration.course);

  // Save the registration FIRST. Checkout must never open unless this row
  // has been written to and read back from Google Sheets successfully.
  const saved = appendPendingRegistration_(registration, amount, paymentProof);
  const proofUrl = saved.paymentProofUrl;
  if (proofUrl) registration.paymentScreenshot = proofUrl;
  if (proofUrl && String(getExistingResponseSheet_().getRange(saved.row, CONFIG.PAYMENT_SCREENSHOT_COL).getValue()) !== proofUrl) {
    throw backendError_("REGISTRATION_SAVE_FAILED", "The payment proof link could not be confirmed in your registration. Checkout was not opened.");
  }

  // Keep Razorpay Checkout enabled, but do not verify or capture payments here.
  // If order creation fails, the Pending registration remains in the Sheet.
  const credentials = razorpayCredentials_();
  const order = razorpayRequest_("/orders", "post", {
    amount: amount,
    currency: CONFIG.CURRENCY,
    receipt: "ws_" + Date.now() + "_" + Utilities.getUuid().substring(0, 8),
    notes: {
      type: "workshop_advance",
      backend: CONFIG.BACKEND_VERSION,
      course: registration.course,
      registration_hash: registrationHash_(registration)
    }
  });

  if (!/^order_[A-Za-z0-9]+$/.test(order.id || "") ||
      order.amount !== amount ||
      order.currency !== CONFIG.CURRENCY) {
    throw backendError_("ORDER_FAILED", "The payment service returned an invalid order. Your registration is saved as Pending; contact SK Bridal Studio before retrying.");
  }

  // Add the Razorpay order ID to the SAME Pending row.
  const sheet = getResponseSheet_();
  sheet.getRange(saved.row, CONFIG.ORDER_ID_COL).setNumberFormat("@");
  sheet.getRange(saved.row, CONFIG.ORDER_ID_COL).setValue(order.id);
  SpreadsheetApp.flush();

  if (String(sheet.getRange(saved.row, CONFIG.ORDER_ID_COL).getDisplayValue()).trim() !== order.id) {
    throw backendError_("SHEET_WRITE_ERROR", "Your registration was saved as Pending, but the order reference could not be confirmed. Contact SK Bridal Studio.");
  }

  return {
    ok: true,
    registrationSaved: true,
    paymentProofSaved: Boolean(proofUrl),
    saved: true,
    row: saved.row,
    keyId: credentials.keyId,
    orderId: order.id,
    amount: order.amount,
    currency: CONFIG.CURRENCY,
    paymentVerification: "AUTOMATIC"
  };
}

// Run once as the owner to authorize Drive and create/select the proof folder.
// Uploads inherit this folder's existing access; no public sharing is enabled.
function setupWorkshopProofUploads() {
  const properties = PropertiesService.getScriptProperties();
  const folderId = properties.getProperty("WORKSHOP_PROOF_FOLDER_ID");
  const folder = folderId ? DriveApp.getFolderById(folderId) : DriveApp.createFolder("SK Bridal Studio - Workshop Payment Proofs");
  properties.setProperty("WORKSHOP_PROOF_FOLDER_ID", folder.getId());
  const report = { ready: true, folderId: folder.getId(), folderUrl: folder.getUrl() };
  console.log(JSON.stringify(report));
  return report;
}

function uploadWorkshopProof_(proof) {
  const maxBytes = 5 * 1024 * 1024;
  const types = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
  const invalid = function(message) { return backendError_("VALIDATION_ERROR", message, { paymentScreenshot: message }); };
  if (!proof || typeof proof !== "object" || !Object.prototype.hasOwnProperty.call(types, proof.mimeType)) throw invalid("Choose a JPG, PNG, WEBP image or a PDF.");
  const data = proof.base64;
  if (typeof data !== "string" || !data.length || data.length > 4 * Math.ceil(maxBytes / 3) || data.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) throw invalid("Choose a valid payment proof file up to 5 MB.");
  let bytes;
  try { bytes = Utilities.base64Decode(data); } catch (_) { throw invalid("The payment proof could not be read. Please choose it again."); }
  if (!bytes.length || bytes.length > maxBytes) throw invalid("Choose a payment proof file up to 5 MB.");
  const starts = function(offset, expected) { return expected.every(function(value, index) { return (bytes[offset + index] & 255) === value; }); };
  const valid = proof.mimeType === "image/jpeg" ? starts(0, [255, 216, 255])
    : proof.mimeType === "image/png" ? starts(0, [137, 80, 78, 71, 13, 10, 26, 10])
    : proof.mimeType === "image/webp" ? starts(0, [82, 73, 70, 70]) && starts(8, [87, 69, 66, 80])
    : starts(0, [37, 80, 68, 70, 45]);
  if (!valid) throw invalid("The file content does not match the selected image or PDF type.");
  const folderId = PropertiesService.getScriptProperties().getProperty("WORKSHOP_PROOF_FOLDER_ID");
  if (!folderId) throw backendError_("PROOF_UPLOAD_NOT_CONFIGURED", "Payment proof uploads are unavailable. Contact SK Bridal Studio or remove the selected file to continue with Razorpay.");
  try {
    const filename = "payment-proof_" + Utilities.getUuid().replace(/-/g, "") + "." + types[proof.mimeType];
    const file = DriveApp.getFolderById(folderId).createFile(Utilities.newBlob(bytes, proof.mimeType, filename));
    return file.getUrl();
  } catch (_) {
    throw backendError_("PROOF_UPLOAD_FAILED", "Your payment proof could not be uploaded. Please try again or contact SK Bridal Studio. Checkout was not opened.");
  }
}

/**
 * Find the first completely empty row in A:R, starting below the headers.
 * A row is considered empty only when every cell in A:R has no displayed
 * value and no formula. If no gap exists, return the next row after lastRow.
 */
function findFirstEmptyDataRow_(sheet) {
  const lastRow = Math.max(sheet.getLastRow(), CONFIG.FIRST_DATA_ROW - 1);
  if (lastRow < CONFIG.FIRST_DATA_ROW) return CONFIG.FIRST_DATA_ROW;

  const rowCount = lastRow - CONFIG.FIRST_DATA_ROW + 1;
  const range = sheet.getRange(CONFIG.FIRST_DATA_ROW, 1, rowCount, 18);
  const values = range.getDisplayValues();
  const formulas = range.getFormulas();

  for (let i = 0; i < values.length; i++) {
    let isEmpty = true;
    for (let j = 0; j < 18; j++) {
      if (String(values[i][j] || "").trim() !== "" || formulas[i][j]) {
        isEmpty = false;
        break;
      }
    }
    if (isEmpty) return CONFIG.FIRST_DATA_ROW + i;
  }

  return lastRow + 1;
}

/**
 * Append one Pending registration row to the existing Form Responses 1 tab.
 * A-K are populated with registration details; L-R are website automation fields.
 * Existing Google Forms rows and headers are not modified.
 */
function appendPendingRegistration_(registration, amountPaise, paymentProof) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);

  try {
    const sheet = getResponseSheet_();
    const details = validateRegistration_(registration);
    // Check and reserve contacts under the same lock, including Pending and
    // older Google Form rows, so simultaneous requests cannot reuse them.
    assertUnusedRegistrationContacts_(sheet, details);
    const proofUrl = paymentProof ? uploadWorkshopProof_(paymentProof) : "";
    if (proofUrl) details.paymentScreenshot = proofUrl;

    // Reuse the first completely empty row after the header instead of
    // always appending after getLastRow(). This preserves existing responses
    // while filling any genuine gaps in the response table.
    const targetRow = findFirstEmptyDataRow_(sheet);
    const amountInRupees = amountPaise / 100;

    // Preserve phone numbers as text so the leading country code is retained.
    sheet.getRange(targetRow, CONFIG.PHONE_COL).setNumberFormat("@");

    const rowValues = [[
      new Date(),                                      // A Timestamp
      cleanValue(details.name, 100),                  // B Full Name
      details.phone,                                  // C Contact/WhatsApp
      cleanValue(details.gender, 50),                 // D Gender
      cleanValue(details.goal, 500),                  // E Main Goal
      cleanValue(details.question, 1000),             // F Comments
      cleanValue(details.experience, 150),            // G Experience
      cleanValue(details.email, 150),                 // H Email
      cleanValue(details.city, 100),                  // I City
      "",                                             // J Score
      cleanValue(details.paymentScreenshot || "", 1000), // K Screenshot URL
      "Pending",                                      // L Payment Status
      "No",                                           // M Confirmation Sent
      "",                                             // N WhatsApp Link
      cleanValue(details.course, 150),                // O Course
      "",                                             // P Razorpay Payment ID
      "",                                             // Q Razorpay Order ID (filled after order creation)
      amountInRupees                                  // R Advance Paid (INR)
    ]];

    sheet.getRange(targetRow, 1, 1, 18).setValues(rowValues);
    SpreadsheetApp.flush();

    // Read back the saved data to verify the row before allowing Checkout.
    const savedValues = sheet.getRange(targetRow, 1, 1, 18).getValues()[0];
    const savedName = String(savedValues[1] || "").trim();
    const savedPhone = String(savedValues[2] || "").replace(/^'/, "").trim();
    const savedEmail = String(savedValues[7] || "").trim().toLowerCase();
    const savedStatus = String(savedValues[11] || "").trim();

    if (savedName !== details.name ||
        savedPhone !== details.phone ||
        savedEmail !== details.email ||
        savedStatus !== "Pending" ||
        Number(savedValues[17]) !== amountInRupees) {
      throw backendError_("REGISTRATION_SAVE_FAILED", "The Pending registration could not be confirmed in Google Sheets. Checkout was not opened.");
    }

    return { row: targetRow, paymentProofUrl: proofUrl };
  } catch (error) {
    if (error && error.code) throw error;
    console.error("Pending registration save failed: " + String(error.message || error));
    throw backendError_("REGISTRATION_SAVE_FAILED", "Could not save your registration to Google Sheets. Checkout was not opened.");
  } finally {
    lock.releaseLock();
  }
}

function assertUnusedRegistrationContacts_(sheet, registration) {
  const lastRow = sheet.getLastRow();
  if (lastRow < CONFIG.FIRST_DATA_ROW) return;
  const rows = sheet.getRange(CONFIG.FIRST_DATA_ROW, 1, lastRow - CONFIG.FIRST_DATA_ROW + 1, 8).getValues();
  const fields = {};
  rows.forEach(function(row) {
    let phone = String(row[CONFIG.PHONE_COL - 1] || "").replace(/\D/g, "");
    if (phone.length === 10) phone = "91" + phone;
    else if (phone.length === 11 && phone.charAt(0) === "0") phone = "91" + phone.substring(1);
    else if (phone.length === 14 && phone.substring(0, 4) === "0091") phone = phone.substring(2);
    const email = String(row[CONFIG.EMAIL_COL - 1] || "").trim().replace(/^'/, "").toLowerCase();
    if (phone === registration.phone) fields.phone = "WhatsApp number already registered.";
    if (email === registration.email) fields.email = "Email already registered.";
  });
  if (Object.keys(fields).length) throw backendError_("DUPLICATE_REGISTRATION", "This phone number or email address has already been registered.", fields);
}

function verifySignature_(orderId, paymentId, signature) {
  const bytes = Utilities.computeHmacSha256Signature(orderId + "|" + paymentId, razorpayCredentials_().secret, Utilities.Charset.UTF_8);
  const expected = bytes.map(function(byte) { return (byte & 255).toString(16).padStart(2, "0"); }).join("");
  let difference = 0;
  const received = signature.toLowerCase();
  for (let index = 0; index < expected.length; index++) difference |= expected.charCodeAt(index) ^ received.charCodeAt(index);
  if (difference !== 0) throw backendError_("PAYMENT_VERIFICATION_FAILED", "Payment signature could not be verified.");
}

function paymentAmountPaise_(value, course) {
  const suggestedAdvance = COURSE_ADVANCES[course] || CONFIG.PAYMENT_AMOUNT / 100;
  const text = String(value === undefined || value === null || value === "" ? suggestedAdvance : value).trim();
  const parts = text.split('.');
  const amount = Number(parts[0]) * 100 + Number((parts[1] || '').padEnd(2, '0'));
  if (!/^\d+(?:\.\d{1,2})?$/.test(text) || !Number.isSafeInteger(amount) || amount < 100) throw backendError_("VALIDATION_ERROR", "Enter an amount of at least INR 1 with up to two decimal places.", { amount: "Enter an amount of at least INR 1 with up to two decimal places." });
  return amount;
}

function paymentMatchesOrder_(payment, orderId, amount) {
  return payment && payment.order_id === orderId && payment.amount === amount && payment.currency === CONFIG.CURRENCY;
}

function pendingRegistration_(record) {
  const raw = record.registration;
  const registration = validateRegistration_(Object.assign({}, raw, { goal: raw.goal || raw.mainGoal }));
  const hashes = [registrationHash_(registration)];
  // Recover an INR 500 order created by the former Firebase bridge when its
  // original server-side registration is still present. Never trust a newly
  // supplied frontend registration during payment verification.
  if (typeof raw.mainGoal === "string") {
    const legacy = {};
    ["name", "email", "phone", "course", "city", "gender", "mainGoal", "experience", "question", "paymentScreenshot"].forEach(function(field) {
      legacy[field] = String(raw[field] || "").trim();
    });
    hashes.push(registrationHash_(legacy));
  }
  return { registration: registration, hashes: hashes };
}

/**
 * Find the existing Pending registration by its Razorpay Order ID.
 * This never creates a second registration row.
 */
function findRegistrationRowByOrderId_(sheet, orderId) {
  const lastRow = sheet.getLastRow();
  if (lastRow < CONFIG.FIRST_DATA_ROW) return null;

  const orderValues = sheet.getRange(
    CONFIG.FIRST_DATA_ROW,
    CONFIG.ORDER_ID_COL,
    lastRow - CONFIG.FIRST_DATA_ROW + 1,
    1
  ).getDisplayValues();

  let found = null;
  for (let i = 0; i < orderValues.length; i++) {
    const savedOrderId = String(orderValues[i][0] || "").replace(/^'/, "").trim();
    if (savedOrderId === orderId) {
      if (found !== null) throw backendError_("SHEET_ROW_CONFLICT", "Multiple registrations match this order ID.");
      found = CONFIG.FIRST_DATA_ROW + i;
    }
  }
  return found;
}

/** Rebuild the normalized registration from the saved Sheet row. */
function registrationFromSheetRow_(sheet, row) {
  const values = sheet.getRange(row, 1, 1, 18).getValues()[0];
  return validateRegistration_({
    name: values[1],
    phone: values[2],
    gender: values[3],
    goal: values[4],
    question: values[5],
    experience: values[6],
    email: values[7],
    city: values[8],
    course: values[14],
    paymentScreenshot: values[10]
  }, true);
}

/**
 * Verify Razorpay Checkout signature, confirm the payment with Razorpay,
 * capture an authorized payment if necessary, then update the SAME Pending row.
 */
function verifyWorkshopPayment_(request) {
  const orderId = request.orderId || request.razorpay_order_id;
  const paymentId = request.paymentId || request.razorpay_payment_id;
  const signature = request.signature || request.razorpay_signature;

  if (typeof orderId !== "string" || !/^order_[A-Za-z0-9]+$/.test(orderId) ||
      typeof paymentId !== "string" || !/^pay_[A-Za-z0-9]+$/.test(paymentId) ||
      typeof signature !== "string" || !/^[a-f0-9]{64}$/i.test(signature)) {
    throw backendError_("PAYMENT_VERIFICATION_FAILED", "Payment verification details are invalid.");
  }

  verifySignature_(orderId, paymentId, signature);

  const sheet = getResponseSheet_();
  const initialRow = findRegistrationRowByOrderId_(sheet, orderId);
  if (!initialRow) {
    throw backendError_("ORDER_NOT_FOUND", "The Pending registration for this Razorpay order could not be found. Contact SK Bridal Studio with your payment ID.");
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const row = findRegistrationRowByOrderId_(sheet, orderId);
    if (!row) throw backendError_("ORDER_NOT_FOUND", "The registration row could not be found.");

    const rowValues = sheet.getRange(row, 1, 1, 18).getValues()[0];
    const currentStatus = String(rowValues[11] || "").trim().toLowerCase();
    const existingPaymentId = String(rowValues[15] || "").replace(/^'/, "").trim();
    const registration = registrationFromSheetRow_(sheet, row);
    const expectedAmountPaise = Math.round(Number(rowValues[17]) * 100);

    if (!Number.isSafeInteger(expectedAmountPaise) || expectedAmountPaise < 100) {
      throw backendError_("SHEET_ROW_CONFLICT", "The saved advance amount is invalid. Please contact SK Bridal Studio.");
    }

    // Idempotent retry: a previously verified row is accepted only for the same payment.
    if (currentStatus === "verified") {
      if (existingPaymentId !== paymentId) {
        throw backendError_("PAYMENT_ALREADY_USED", "This order is already linked to a different payment ID.");
      }
      // Recheck the payment with Razorpay on retries before confirming success.
    }

    if (currentStatus !== "pending" && currentStatus !== "verified") {
      throw backendError_("SHEET_ROW_CONFLICT", "This registration is not Pending and needs review.");
    }

    const order = razorpayRequest_("/orders/" + encodeURIComponent(orderId));
    if (order.id !== orderId ||
        order.currency !== CONFIG.CURRENCY ||
        order.amount !== expectedAmountPaise ||
        !order.notes ||
        order.notes.type !== "workshop_advance" ||
        order.notes.course !== registration.course ||
        order.notes.registration_hash !== registrationHash_(registration)) {
      throw backendError_("PAYMENT_VERIFICATION_FAILED", "The Razorpay order does not match the saved registration or advance amount.");
    }

    const paymentPath = "/payments/" + encodeURIComponent(paymentId);
    let payment = razorpayRequest_(paymentPath);

    if (!payment || payment.id !== paymentId ||
        !paymentMatchesOrder_(payment, orderId, expectedAmountPaise)) {
      throw backendError_("PAYMENT_VERIFICATION_FAILED", "Payment ID, order, amount or currency does not match.");
    }

    // If auto-capture is enabled, payment is already captured and this is skipped.
    if (payment.status === "authorized") {
      try {
        razorpayRequest_(paymentPath + "/capture", "post", {
          amount: expectedAmountPaise,
          currency: CONFIG.CURRENCY
        });
      } catch (captureError) {
        console.warn("Capture request returned an error; checking payment status again.");
      }
      payment = razorpayRequest_(paymentPath);
    }

    if (payment.status !== "captured" || payment.captured !== true ||
        !paymentMatchesOrder_(payment, orderId, expectedAmountPaise)) {
      throw backendError_("PAYMENT_NOT_CAPTURED", "Payment is not captured yet. If you were charged, do not pay again; contact SK Bridal Studio.");
    }

    try {
      const saved = saveVerifiedRegistration_(row, registration, orderId, paymentId, expectedAmountPaise);
      queueStudioReceipt_(payment, registration);
      return saved;
    } catch (error) {
      const failure = backendError_("REGISTRATION_SAVE_FAILED", "Your payment was captured, but the registration update could not be confirmed. Contact SK Bridal Studio with your payment ID. Do not pay again; retry only verification.");
      failure.verified = true;
      failure.paymentCaptured = true;
      failure.saveCause = error.code || "SHEET_WRITE_ERROR";
      throw failure;
    }
  } finally {
    lock.releaseLock();
  }
}

/** Update the existing Pending row; never append a duplicate registration. */
function saveVerifiedRegistration_(row, registration, orderId, paymentId, amountPaise) {
  const sheet = getResponseSheet_();
  validateRegistration_(registration, true);
  // Re-resolve the order after network calls; row numbers can move.
  row = findRegistrationRowByOrderId_(sheet, orderId);
  if (!row) throw backendError_("ORDER_NOT_FOUND", "The Pending registration for this order is missing.");
  const values = sheet.getRange(row, 1, 1, 18).getValues()[0];
  const status = String(values[11] || "").trim().toLowerCase();
  const existingPaymentId = String(values[15] || "").replace(/^'/, "").trim();
  if ((status !== "pending" && status !== "verified") || (existingPaymentId && existingPaymentId !== paymentId) || (status === "verified" && existingPaymentId !== paymentId)) throw backendError_("SHEET_ROW_CONFLICT", "The registration payment state needs review.");
  if (Math.round(Number(values[17]) * 100) !== amountPaise) throw backendError_("SHEET_ROW_CONFLICT", "The registration amount changed during verification.");
  if (registrationHash_(registrationFromSheetRow_(sheet, row)) !== registrationHash_(registration)) throw backendError_("SHEET_ROW_CONFLICT", "The registration details changed during verification.");
  const paymentRows = sheet.getRange(CONFIG.FIRST_DATA_ROW, CONFIG.PAYMENT_ID_COL, sheet.getLastRow() - CONFIG.FIRST_DATA_ROW + 1, 1).getValues();
  paymentRows.forEach(function(value, index) {
    if (String(value[0] || "").replace(/^'/, "").trim() === paymentId && CONFIG.FIRST_DATA_ROW + index !== row) throw backendError_("PAYMENT_ALREADY_USED", "This payment is already linked to another registration.");
  });
  const duplicate = status === "verified";
  const previousConfirmation = String(values[12] || "").trim();
  const confirmation = duplicate && /^(yes|sent|confirmation sent)$/i.test(previousConfirmation) ? previousConfirmation : "Ready to Send";
  const whatsapp = buildWhatsAppLinks_(registration.phone, buildConfirmationMessage_(registration.name, amountPaise / 100, registration.course)).app;
  // Only L-R change. Keep A-K and the existing first-empty-row saver intact.
  // IDs are already text; do not require typed-column number-format changes.
  sheet.getRange(row, CONFIG.PAYMENT_COL, 1, 7).setValues([["Verified", confirmation, whatsapp, registration.course, paymentId, orderId, amountPaise / 100]]);
  SpreadsheetApp.flush();
  const saved = sheet.getRange(row, 1, 1, 18).getValues()[0];
  if (String(saved[11]).toLowerCase() !== "verified" || !saved[13] || String(saved[15]) !== paymentId || String(saved[16]) !== orderId || Math.round(Number(saved[17]) * 100) !== amountPaise) throw backendError_("REGISTRATION_SAVE_FAILED", "The verified row could not be read back.");
  // A plain, valid URL is already saved; keep the existing rich-link workflow.
  if (confirmation === "Ready to Send") {
    try { createWhatsAppLink_(sheet, row); SpreadsheetApp.flush(); }
    catch (_) { console.warn("Registration saved; the plain WhatsApp link remains available."); }
  }
  return { ok: true, verified: true, saved: true, duplicate: duplicate, row: row,
    paymentId: paymentId, orderId: orderId, amount: amountPaise, currency: CONFIG.CURRENCY };
}

// Bridal advances use the same Razorpay account but a separate worksheet.
// A customer acknowledgement records that availability was discussed; it is
// not an automatic calendar check or a replacement for studio confirmation.
const BRIDAL_HEADERS = ["Created", "Name", "Email", "Phone", "Event Date", "Session", "Advance (INR)", "Payment Status", "Order ID", "Payment ID", "Verified At", "Availability Acknowledged", "Booking Hash", "Request ID"];

function bridalSheet_() {
  const book = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  let sheet = book.getSheetByName("Bridal Bookings");
  if (!sheet) {
    sheet = book.insertSheet("Bridal Bookings");
    sheet.getRange(1, 1, 1, BRIDAL_HEADERS.length).setValues([BRIDAL_HEADERS]);
    SpreadsheetApp.flush();
  }
  if (JSON.stringify(sheet.getRange(1, 1, 1, BRIDAL_HEADERS.length).getValues()[0]) !== JSON.stringify(BRIDAL_HEADERS)) throw backendError_("BRIDAL_SHEET_CONFLICT", "The Bridal Bookings worksheet needs review by SK Bridal Studio.");
  return sheet;
}

function validateBridalBooking_(raw) {
  raw = raw && typeof raw === "object" ? raw : {};
  const booking = {};
  ["name", "email", "phone", "eventDate", "session"].forEach(function(key) { booking[key] = String(raw[key] || "").trim(); });
  booking.email = booking.email.toLowerCase();
  booking.phone = booking.phone.replace(/\D/g, "");
  if (booking.phone.length === 10) booking.phone = "91" + booking.phone;
  const date = new Date(booking.eventDate + "T12:00:00Z");
  if (!booking.name || booking.name.length > 100 || booking.email.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(booking.email) || !/^91[6-9][0-9]{9}$/.test(booking.phone) || !/^\d{4}-\d{2}-\d{2}$/.test(booking.eventDate) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== booking.eventDate || ["Muhurtham", "Reception", "Engagement", "Other bridal session"].indexOf(booking.session) === -1) {
    throw backendError_("VALIDATION_ERROR", "Enter your name, valid email, Indian mobile number, event date and session.");
  }
  return booking;
}

function createBridalOrder_(request) {
  const booking = validateBridalBooking_(request.booking);
  if (request.availabilityConfirmed !== true) throw backendError_("AVAILABILITY_REQUIRED", "Contact SK Bridal Studio and confirm availability before paying.");
  const requestId = String(request.requestId || "");
  if (!/^[a-zA-Z0-9-]{16,80}$/.test(requestId)) throw backendError_("INVALID_REQUEST", "The booking reference is invalid. Refresh and try again.");
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = bridalSheet_();
    const hash = registrationHash_(booking);
    const values = sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 14).getValues() : [];
    let row = 0;
    let existing;
    values.forEach(function(value, index) {
      if (String(value[13]) === requestId || (String(value[3]) === booking.phone && String(value[4]) === booking.eventDate && String(value[5]) === booking.session)) {
        if (row) throw backendError_("BRIDAL_SHEET_CONFLICT", "Multiple bridal bookings match these details. Contact SK Bridal Studio before paying.");
        row = index + 2; existing = value;
      }
    });
    const credentials = razorpayCredentials_();
    if (existing) {
      if (String(existing[12]) !== hash) throw backendError_("BOOKING_EXISTS", "A booking already exists for this phone, date and session. Contact SK Bridal Studio before changing the details.");
      if (String(existing[7]) === "Verified") throw backendError_("BOOKING_ALREADY_PAID", "Your advance is already verified. Contact SK Bridal Studio for your booking confirmation; do not pay again.");
      if (String(existing[7]) !== "Pending" || Number(existing[6]) !== 2000 || String(existing[11]) !== "Yes") throw backendError_("BRIDAL_SHEET_CONFLICT", "Your existing booking needs review. Contact SK Bridal Studio before paying.");
      if (existing[8]) return { ok: true, bookingSaved: true, orderId: String(existing[8]), keyId: credentials.keyId, amount: 200000, currency: "INR" };
    } else {
      row = sheet.getLastRow() + 1;
      sheet.getRange(row, 1, 1, 14).setNumberFormat("@");
      sheet.getRange(row, 1, 1, 14).setValues([[new Date(), cleanValue(booking.name,100), cleanValue(booking.email,150), booking.phone, booking.eventDate, booking.session, 2000, "Pending", "", "", "", "Yes", hash, requestId]]);
      SpreadsheetApp.flush();
      const saved = sheet.getRange(row, 1, 1, 14).getValues()[0];
      if (String(saved[12]) !== hash || String(saved[13]) !== requestId || String(saved[7]) !== "Pending") throw backendError_("REGISTRATION_SAVE_FAILED", "Your bridal booking details could not be confirmed. Checkout was not opened.");
    }
    const order = razorpayRequest_("/orders", "post", { amount: 200000, currency: "INR", receipt: "bridal_" + requestId.slice(0, 28), notes: { type: "bridal_advance", booking_hash: hash, event_date: booking.eventDate, session: booking.session } });
    if (!/^order_[A-Za-z0-9]+$/.test(order.id || "") || order.amount !== 200000 || order.currency !== "INR") throw backendError_("ORDER_FAILED", "The bridal payment order could not be confirmed. Contact SK Bridal Studio before paying.");
    sheet.getRange(row, 9).setValue(order.id);
    SpreadsheetApp.flush();
    if (String(sheet.getRange(row, 9).getValue()) !== order.id) throw backendError_("REGISTRATION_SAVE_FAILED", "The bridal payment reference could not be saved. Checkout was not opened.");
    return { ok: true, bookingSaved: true, orderId: order.id, keyId: credentials.keyId, amount: 200000, currency: "INR" };
  } finally { lock.releaseLock(); }
}

function verifyBridalPayment_(request) {
  const orderId = request.orderId, paymentId = request.paymentId, signature = request.signature;
  if (typeof orderId !== "string" || !/^order_[A-Za-z0-9]+$/.test(orderId) || typeof paymentId !== "string" || !/^pay_[A-Za-z0-9]+$/.test(paymentId) || typeof signature !== "string" || !/^[a-f0-9]{64}$/i.test(signature)) throw backendError_("PAYMENT_VERIFICATION_FAILED", "Payment verification details are invalid.");
  verifySignature_(orderId, paymentId, signature);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = bridalSheet_();
    const rows = sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 14).getValues() : [];
    let row = 0, saved;
    rows.forEach(function(value, index) {
      if (String(value[9]) === paymentId && String(value[8]) !== orderId) throw backendError_("PAYMENT_ALREADY_USED", "This payment is linked to another booking.");
      if (String(value[8]) === orderId) {
        if (row) throw backendError_("BRIDAL_SHEET_CONFLICT", "Multiple bridal bookings match this order.");
        row = index + 2; saved = value;
      }
    });
    if (!row) throw backendError_("ORDER_NOT_FOUND", "No bridal booking matches this payment order.");
    if ((String(saved[7]) !== "Pending" && String(saved[7]) !== "Verified") || (saved[9] && String(saved[9]) !== paymentId) || Number(saved[6]) !== 2000) throw backendError_("BRIDAL_SHEET_CONFLICT", "This booking payment needs studio review. Do not pay again.");
    const booking = validateBridalBooking_({ name: String(saved[1]).replace(/^'/,""), email: String(saved[2]).replace(/^'/,""), phone: saved[3], eventDate: saved[4], session: saved[5] });
    if (registrationHash_(booking) !== String(saved[12]) || String(saved[11]) !== "Yes") throw backendError_("BRIDAL_SHEET_CONFLICT", "The saved bridal booking details changed. Contact SK Bridal Studio.");
    const order = razorpayRequest_("/orders/" + encodeURIComponent(orderId));
    if (order.id !== orderId || order.amount !== 200000 || order.currency !== "INR" || !order.notes || order.notes.type !== "bridal_advance" || order.notes.booking_hash !== String(saved[12])) throw backendError_("PAYMENT_VERIFICATION_FAILED", "The payment order does not match the bridal booking.");
    const path = "/payments/" + encodeURIComponent(paymentId);
    let payment = razorpayRequest_(path);
    if (payment.id !== paymentId || !paymentMatchesOrder_(payment,orderId,200000)) throw backendError_("PAYMENT_VERIFICATION_FAILED", "The payment does not match this booking.");
    if (payment.status === "authorized") {
      try { razorpayRequest_(path + "/capture", "post", { amount: 200000, currency: "INR" }); } catch (_) { console.warn("Checking bridal payment capture status."); }
      payment = razorpayRequest_(path);
    }
    if (payment.id !== paymentId || payment.status !== "captured" || payment.captured !== true || !paymentMatchesOrder_(payment,orderId,200000)) throw backendError_("PAYMENT_NOT_CAPTURED", "Payment is not confirmed yet. If charged, do not pay again; retry verification.");
    try {
      // Sheet rows may be sorted manually while Razorpay requests are in flight.
      const current = sheet.getRange(2, 1, sheet.getLastRow() - 1, 14).getValues();
      const matches = [];
      current.forEach(function(value, index) { if (String(value[8]) === orderId) matches.push({ row: index + 2, value: value }); });
      if (matches.length !== 1) throw new Error("Booking row changed during verification");
      row = matches[0].row;
      const latest = matches[0].value;
      if ([1,2,3,4,5,6,11,12].some(function(index) { return String(latest[index]) !== String(saved[index]); }) || (latest[9] && String(latest[9]) !== paymentId) || (String(latest[7]) !== "Pending" && String(latest[7]) !== "Verified")) throw new Error("Booking details changed during verification");
      sheet.getRange(row, 8, 1, 4).setValues([["Verified", orderId, paymentId, saved[10] || new Date()]]);
      SpreadsheetApp.flush();
      const confirmed = sheet.getRange(row, 8, 1, 4).getValues()[0];
      if (String(confirmed[0]) !== "Verified" || String(confirmed[1]) !== orderId || String(confirmed[2]) !== paymentId) throw new Error("Read-back failed");
    } catch (_) {
      const error = backendError_("REGISTRATION_SAVE_FAILED", "Your bridal advance was captured but its saved status is not confirmed. Do not pay again. Retry verification or contact SK Bridal Studio.");
      error.verified = true; error.paymentCaptured = true; throw error;
    }
    return { ok: true, verified: true, saved: true, orderId: orderId, paymentId: paymentId, amount: 200000, currency: "INR" };
  } finally { lock.releaseLock(); }
}

function doGet() {
  const properties = PropertiesService.getScriptProperties();
  let sheetAccessible = false;
  let sheetError = null;
  try {
    getResponseSheet_();
    SpreadsheetApp.flush();
    sheetAccessible = true;
  } catch (error) {
    sheetError = String(error.message || error);
  }
  const credentialsConfigured = Boolean(
    properties.getProperty("RAZORPAY_KEY_ID") &&
    properties.getProperty("RAZORPAY_KEY_SECRET")
  );
  return jsonResponse({
    ok: sheetAccessible && credentialsConfigured,
    backend: "google-apps-script",
    version: CONFIG.BACKEND_VERSION,
    sheet: CONFIG.SHEET_NAME,
    sheetAccessible: sheetAccessible,
    sheetError: sheetError,
    credentialsConfigured: credentialsConfigured,
    defaultAmount: CONFIG.PAYMENT_AMOUNT / 100,
    courseFees: COURSE_FEES,
    courseAdvances: COURSE_ADVANCES,
    bridalPayments: true,
    bridalAdvance: 2000,
    minimumAmount: 1,
    currency: CONFIG.CURRENCY
  });
}

function testWorkshopSheetConnection() {
  const sheet = getResponseSheet_();
  SpreadsheetApp.flush();
  const result = {
    spreadsheetName: sheet.getParent().getName(),
    sheetName: sheet.getName(),
    lastRow: sheet.getLastRow(),
    maxColumns: sheet.getMaxColumns(),
    headersLtoR: sheet.getRange(1, 12, 1, 7).getDisplayValues()[0]
  };
  Logger.log(JSON.stringify(result));
  return result;
}

function setupWorkshopRegistration() {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { getResponseSheet_(); SpreadsheetApp.flush(); }
  finally { lock.releaseLock(); }
  const status = JSON.parse(doGet().getContent());
  console.log(JSON.stringify(status));
  return status;
}

function cleanValue(value, maxLength) {
  const text = String(value || "")
    .trim()
    .slice(0, maxLength);

  // Prevent Google Sheets formula injection.
  return /^[=+\-@]/.test(text)
    ? "'" + text
    : text;
}


// =====================================================
// 5. JSON RESPONSE
// =====================================================

function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}


// =====================================================
// 6. AUTOMATIC PAYMENT STATUS EDIT HANDLER
// =====================================================

function handlePaymentStatusEdit(e) {

  if (!e || !e.range) return;

  const sheet = e.range.getSheet();

  if (sheet.getName() !== CONFIG.SHEET_NAME) return;

  // Only respond to edits in Payment Status column.
  if (e.range.getColumn() !== CONFIG.PAYMENT_COL) return;

  // Ignore multi-cell edits.
  if (
    e.range.getNumRows() !== 1 ||
    e.range.getNumColumns() !== 1
  ) return;

  const row = e.range.getRow();

  if (row < CONFIG.FIRST_DATA_ROW) return;

  createWhatsAppLink_(sheet, row);
}


// =====================================================
// 7. CREATE WHATSAPP CONFIRMATION LINK
// =====================================================

function createWhatsAppLink_(sheet, row) {

  const status = String(
    sheet.getRange(row, CONFIG.PAYMENT_COL).getDisplayValue()
  ).trim().toLowerCase();

  const linkCell = sheet.getRange(
    row,
    CONFIG.WHATSAPP_LINK_COL
  );

  // Only generate a link when payment is verified.
  if (status !== "verified") {
    linkCell.clearContent();
    return;
  }

  const name = String(
    sheet.getRange(row, CONFIG.NAME_COL).getDisplayValue()
  ).trim();

  let phone = String(
    sheet.getRange(row, CONFIG.PHONE_COL).getDisplayValue()
  ).replace(/\D/g, "");

  // Convert Indian mobile numbers to international format.
  if (phone.length === 10) {
    phone = "91" + phone;

  } else if (phone.length === 11 && phone.startsWith("0")) {
    phone = "91" + phone.substring(1);
  }

  if (!name || phone.length < 8 || phone.length > 15) {
    linkCell.setValue("Check student name / phone");
    return;
  }

  const advance = Number(sheet.getRange(row, CONFIG.ADVANCE_COL).getValue());
  const course = String(sheet.getRange(row, CONFIG.COURSE_COL).getDisplayValue()).trim();
  const message = buildConfirmationMessage_(name, advance, course);

  const links = buildWhatsAppLinks_(phone, message);
  // Open Web directly on a computer; use App on a phone. Both links carry
  // the same UTF-8 message without passing through the wa.me short link.
  const webLabel = "WhatsApp Web";
  const appLabel = "WhatsApp App";
  const label = webLabel + " | " + appLabel;
  const richText = SpreadsheetApp.newRichTextValue()
    .setText(label)
    .setLinkUrl(0, webLabel.length, links.web)
    .setLinkUrl(webLabel.length + 3, label.length, links.app)
    .build();

  linkCell.setRichTextValue(richText);

  // Update confirmation status.
  const confirmationCell = sheet.getRange(
    row,
    CONFIG.CONFIRMATION_COL
  );

  const currentStatus = String(
    confirmationCell.getDisplayValue()
  ).trim();

  if (currentStatus !== "Confirmation Sent") {
    confirmationCell.setValue("Ready to Send");
  }
}


// =====================================================
// 8. WHATSAPP CONFIRMATION MESSAGE
// =====================================================

function buildWhatsAppLinks_(phone, message) {
  // Encode the complete Unicode string once; never encode individual UTF-16
  // halves of emoji or encode an already encoded message a second time.
  const encoded = encodeURIComponent(message);
  if (decodeURIComponent(encoded) !== message || /%EF%BF%BD/i.test(encoded)) {
    throw new Error("WhatsApp message contains damaged text. Check the saved student details and rebuild the link.");
  }
  const query = "?phone=" + encodeURIComponent(phone) + "&text=" + encoded;
  return {
    web: "https://web.whatsapp.com/send" + query,
    app: "https://api.whatsapp.com/send" + query
  };
}

function buildConfirmationMessage_(name, advance, course) {
  // Build emojis from Unicode code points at runtime to avoid source-file
  // encoding corruption when copied into the Apps Script editor.
  const emoji = function() {
    return Array.prototype.map.call(arguments, function(point) {
      return String.fromCodePoint(point);
    }).join("");
  };

  const studentName = String(name || "Student").trim();
  const selectedCourse = String(course || "").trim();
  const totalFee = COURSE_FEES[selectedCourse];
  // Legacy saved courses may not have a configured total fee.
  const paidValue = Number(advance);
  const paid = Number.isFinite(paidValue) && paidValue >= 0 ? paidValue : 500;
  const remaining = totalFee ? Math.max(0, totalFee - paid) : null;
  const money = function(value) {
    return String.fromCodePoint(0x20B9) + Number(value).toLocaleString("en-IN");
  };

  const party = emoji(0x1F389);
  const heart = emoji(0x1F496);
  const check = emoji(0x2705);
  const makeup = emoji(0x1F484);
  const sparkles = emoji(0x2728);
  const books = emoji(0x1F4DA);
  const calendar = emoji(0x1F4C5);
  const globe = emoji(0x1F310);
  const speaking = emoji(0x1F5E3, 0xFE0F);
  const moneyBag = emoji(0x1F4B0);
  const pin = emoji(0x1F4CC);
  const redHeart = emoji(0x2764, 0xFE0F);

  return [
    party + " REGISTRATION CONFIRMED! " + party,
    "",
    "Hi " + studentName + "! " + heart,
    "",
    "Congratulations! Your advance payment of " + money(paid) + " has been successfully verified. " + check,
    "",
    "Your seat for the following SK BRIDAL STUDIO course is confirmed: " + makeup + sparkles,
    selectedCourse,
    "",
    books + " COURSE DETAILS:",
    "",
    calendar + " Schedule: Details will be shared separately",
    globe + " Mode: Online Live",
    speaking + " Language: Tamil + English",
    "",
    moneyBag + " PAYMENT DETAILS:",
    "",
    "Advance Paid: " + money(paid),
    "Remaining Balance: " + (remaining === null ? "Please contact SK Bridal Studio" : money(remaining)),
    "Please pay the remaining balance as per the payment schedule shared by SK Bridal Studio.",
    "",
    pin + " The session details and joining instructions will be shared with you before the course.",
    "",
    "Thank you for choosing SK Bridal Studio! " + redHeart,
    "",
    "We're excited to be part of your makeup learning journey!",
    "",
    "Warm regards,",
    "SK BRIDAL STUDIO " + heart
  ].join("\n");
}


// =====================================================
// 9. REBUILD ALL VERIFIED STUDENT LINKS
// =====================================================

function rebuildVerifiedLinks() {

  const sheet = getResponseSheet_();

  const lastRow = sheet.getLastRow();

  if (lastRow < CONFIG.FIRST_DATA_ROW) {
    Logger.log("No student records found.");
    return;
  }

  const statuses = sheet.getRange(
    CONFIG.FIRST_DATA_ROW,
    CONFIG.PAYMENT_COL,
    lastRow - CONFIG.FIRST_DATA_ROW + 1,
    1
  ).getDisplayValues();

  let count = 0;

  for (let i = 0; i < statuses.length; i++) {

    if (
      String(statuses[i][0]).trim().toLowerCase() === "verified"
    ) {

      const row = CONFIG.FIRST_DATA_ROW + i;

      createWhatsAppLink_(sheet, row);

      count++;
    }
  }

  SpreadsheetApp.flush();

  Logger.log(
    "Successfully rebuilt " + count + " WhatsApp links."
  );
}


// =====================================================
// 10. INSTALL AUTOMATIC EDIT TRIGGER
// RUN THIS FUNCTION ONCE
// =====================================================

function setupEditTrigger() {

  const ss = SpreadsheetApp.openById(
    CONFIG.SPREADSHEET_ID
  );

  const triggers = ScriptApp.getProjectTriggers();

  // Remove duplicate triggers.
  triggers.forEach(function(trigger) {

    if (
      trigger.getHandlerFunction() ===
      "handlePaymentStatusEdit"
    ) {
      ScriptApp.deleteTrigger(trigger);
    }

  });

  // Create a new edit trigger.
  ScriptApp.newTrigger("handlePaymentStatusEdit")
    .forSpreadsheet(ss)
    .onEdit()
    .create();

  Logger.log("Automatic payment trigger installed successfully.");
}


// =====================================================
// 11. REGENERATE LINK FOR SELECTED STUDENT
// =====================================================

function regenerateSelectedStudentLink() {

  const sheet = getResponseSheet_();

  const activeRange = sheet.getActiveRange();

  if (!activeRange) {
    throw new Error("Please select a student row.");
  }

  const row = activeRange.getRow();

  if (row < CONFIG.FIRST_DATA_ROW) {
    throw new Error("Select a student data row first.");
  }

  createWhatsAppLink_(sheet, row);

  SpreadsheetApp.flush();

  Logger.log(
    "WhatsApp link regenerated for row " + row
  );
}


// =====================================================
// 12. TEST WHATSAPP EMOJI ENCODING
// =====================================================

function testWhatsAppEmojiEncoding() {
  const message = buildConfirmationMessage_("Emoji Test", 500, "2-Day Online Live Demo Workshop");
  const encoded = encodeURIComponent(message);
  const replacementCharacterFound = message.indexOf(String.fromCharCode(0xFFFD)) !== -1;
  const encodedEmojiFound = /%F0%9F/i.test(encoded);
  const courseNameFound = message.indexOf("2-Day Online Live Demo Workshop") !== -1;
  const links = buildWhatsAppLinks_("919876543210", message);
  const linksPreserveMessage = [links.web, links.app].every(function(url) {
    return decodeURIComponent(url.split("&text=")[1]) === message;
  });

  console.log("Generated message: " + message);
  console.log("Encoded WhatsApp text: " + encoded);
  console.log("Replacement character found: " + replacementCharacterFound);
  console.log("Emoji UTF-8 encoding found: " + encodedEmojiFound);

  if (replacementCharacterFound || !encodedEmojiFound || !courseNameFound || !linksPreserveMessage) {
    throw new Error("Emoji generation or URL encoding failed.");
  }

  return {
    ok: true,
    replacementCharacterFound: false,
    encodedEmojiFound: true,
    courseNameFound: courseNameFound,
    linksPreserveMessage: linksPreserveMessage,
    webTestUrl: links.web,
    appTestUrl: links.app
  };
}


function testWhatsAppEmojiLink() { return testWhatsAppEmojiEncoding(); }

// Server-only Razorpay Payment Links. Included here so a single-file deployment is complete.
// Credentials stay in Script Properties; this action never sends notifications.
function bridalPaymentLinkStatus_() {
  const properties = PropertiesService.getScriptProperties();
  const key = properties.getProperty("RAZORPAY_KEY_ID") || "";
  return { ok: true, api: "bridal-payment-links-v1", checkoutProfile: "standard-checkout-v1", ready: Boolean(key && properties.getProperty("RAZORPAY_KEY_SECRET")), mode: key.indexOf("rzp_live_") === 0 ? "live" : key.indexOf("rzp_test_") === 0 ? "test" : "unconfigured" };
}

// Multi-day advances use the same Standard Checkout SDK as workshop payments.
function createBridalCheckout_(request) {
  if (request.availabilityConfirmed !== true || request.detailsSent !== true) throw backendError_("AVAILABILITY_REQUIRED", "Confirm availability and send your booking details before paying.");
  const booking = validateBridalLinkBooking_(request.booking);
  const amount = ({ 1: 200000, 2: 300000, 3: 400000 })[booking.days.length];
  const hash = registrationHash_(booking), receipt = "brdc_" + hash.slice(0, 32);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    // Do not create a second payable route for a booking with a hosted link.
    const legacy = razorpayRequest_("/payment_links?reference_id=" + encodeURIComponent("brd_" + hash.slice(0, 32)), "get");
    if (!Array.isArray(legacy.payment_links)) throw backendError_("PAYMENT_LINK_INVALID", "Existing booking payment status could not be checked. Please retry.");
    legacy.payment_links.filter(function(link) { return link.reference_id === "brd_" + hash.slice(0, 32); }).forEach(function(link) {
      if (link.status === "paid" || Number(link.amount_paid) > 0) throw backendError_("BOOKING_ALREADY_PAID", "A payment is already recorded for this booking. Contact SK Bridal Studio with your receipt; do not pay again.");
      if (link.status !== "cancelled" && link.status !== "expired") throw backendError_("EXISTING_PAYMENT_LINK", "This booking already has a payment link. Contact SK Bridal Studio to review that link before switching to checkout; do not pay twice.");
    });
    const findOrder = function() {
      const result = razorpayRequest_("/orders?receipt=" + encodeURIComponent(receipt), "get");
      if (!Array.isArray(result.items)) throw backendError_("ORDER_FAILED", "Existing payment order could not be checked. Please retry.");
      const matches = result.items.filter(function(order) { return order.receipt === receipt; });
      if (matches.length > 1) throw backendError_("ORDER_CONFLICT", "Multiple payment orders match this booking. Contact SK Bridal Studio before paying.");
      return matches[0] || null;
    };
    let order = findOrder();
    if (!order) {
      try {
        order = razorpayRequest_("/orders", "post", { amount: amount, currency: "INR", receipt: receipt, partial_payment: false, notes: {
          type: "bridal_checkout", booking_hash: hash, days: String(booking.days.length),
          event_dates: booking.days.map(function(day) { return day.eventDate; }).join(", "),
          sessions: booking.days.map(function(day) { return day.session; }).join(", "),
          client_name: booking.name, client_email: booking.email, venue: booking.venue
        } });
      } catch (error) {
        order = findOrder();
        if (!order) throw error;
      }
    }
    if (order.status === "paid" || Number(order.amount_paid) > 0) throw backendError_("BOOKING_ALREADY_PAID", "A payment is already recorded for this booking. Do not pay again; contact SK Bridal Studio with your receipt.");
    if (!/^order_[A-Za-z0-9]+$/.test(order.id || "") || order.receipt !== receipt || order.amount !== amount || order.currency !== "INR" || ["created", "attempted"].indexOf(order.status) === -1 || !order.notes || order.notes.type !== "bridal_checkout" || order.notes.booking_hash !== hash || Number(order.notes.days) !== booking.days.length) throw backendError_("ORDER_FAILED", "The bridal payment order could not be confirmed. Contact SK Bridal Studio before paying.");
    return { ok: true, orderId: order.id, keyId: razorpayCredentials_().keyId, amount: amount, currency: "INR" };
  } finally { lock.releaseLock(); }
}

function verifyBridalCheckout_(request) {
  const orderId = request.orderId, paymentId = request.paymentId, signature = request.signature;
  if (typeof orderId !== "string" || !/^order_[A-Za-z0-9]+$/.test(orderId) || typeof paymentId !== "string" || !/^pay_[A-Za-z0-9]+$/.test(paymentId) || typeof signature !== "string" || !/^[a-f0-9]{64}$/i.test(signature)) throw backendError_("PAYMENT_VERIFICATION_FAILED", "Invalid payment verification details.");
  verifySignature_(orderId, paymentId, signature);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const order = razorpayRequest_("/orders/" + encodeURIComponent(orderId));
    const notes = order.notes || {}, amount = ({ 1: 200000, 2: 300000, 3: 400000 })[notes.days];
    if (order.id !== orderId || notes.type !== "bridal_checkout" || !/^[a-f0-9]{64}$/.test(notes.booking_hash || "") || order.receipt !== "brdc_" + notes.booking_hash.slice(0, 32) || !amount || order.amount !== amount || order.currency !== "INR") throw backendError_("PAYMENT_VERIFICATION_FAILED", "The order does not match a bridal booking advance.");
    const path = "/payments/" + encodeURIComponent(paymentId);
    let payment = razorpayRequest_(path);
    if (payment.id !== paymentId || !paymentMatchesOrder_(payment, orderId, amount)) throw backendError_("PAYMENT_VERIFICATION_FAILED", "The payment does not match this booking.");
    if (payment.status === "authorized") {
      try { razorpayRequest_(path + "/capture", "post", { amount: amount, currency: "INR" }); } catch (_) { console.warn("Checking bridal checkout capture status."); }
      payment = razorpayRequest_(path);
    }
    if (payment.id !== paymentId || !paymentMatchesOrder_(payment, orderId, amount) || payment.status !== "captured" || payment.captured !== true) throw backendError_("PAYMENT_NOT_CAPTURED", "Payment is not confirmed yet. If charged, do not pay again; retry verification.");
    queueStudioReceipt_(payment, { name: notes.client_name, email: notes.client_email || payment.email,
      dates: notes.event_dates, sessions: notes.sessions, venue: notes.venue });
    return { ok: true, verified: true, orderId: orderId, paymentId: paymentId, amount: amount, currency: "INR" };
  } finally { lock.releaseLock(); }
}

function validateBridalLinkBooking_(raw) {
  raw = raw && typeof raw === "object" ? raw : {};
  const booking = { name: String(raw.name || "").trim(), email: String(raw.email || "").trim().toLowerCase(), phone: String(raw.phone || "").replace(/\D/g, ""), venue: String(raw.venue || "").trim(), days: [] };
  if (/^[6-9][0-9]{9}$/.test(booking.phone)) booking.phone = "91" + booking.phone;
  if (!booking.name || booking.name.length > 100 || booking.email.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(booking.email) || !/^91[6-9][0-9]{9}$/.test(booking.phone) || booking.venue.length > 200 || !Array.isArray(raw.days) || raw.days.length < 1 || raw.days.length > 3) throw backendError_("VALIDATION_ERROR", "Check your booking contact details and choose 1, 2 or 3 days.");
  const sessions = ["Muhurtham", "Reception", "Engagement", "Baby Shower", "Puberty Ceremony", "Commercial Shoot", "Other bridal session"];
  const dates = {};
  raw.days.forEach(function(entry) {
    const day = { eventDate: String(entry && entry.eventDate || "").trim(), session: String(entry && entry.session || "").trim() };
    if (!bridalIsIsoDate_(day.eventDate) || dates[day.eventDate] || sessions.indexOf(day.session) === -1) throw backendError_("VALIDATION_ERROR", "Choose a different valid date and session for each booking day.");
    dates[day.eventDate] = true;
    booking.days.push(day);
  });
  return booking;
}

function createBridalPaymentLink_(request) {
  if (request.availabilityConfirmed !== true || request.detailsSent !== true) throw backendError_("AVAILABILITY_REQUIRED", "Confirm availability with SK Bridal Studio and send your booking details before paying.");
  const booking = validateBridalLinkBooking_(request.booking);
  // Calculate paise on the server. Ignore any client-supplied amount.
  const amount = ({ 1: 200000, 2: 300000, 3: 400000 })[booking.days.length];
  const hash = registrationHash_(booking);
  const reference = "brd_" + hash.slice(0, 32);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const findExisting = function() {
      const response = razorpayRequest_("/payment_links?reference_id=" + encodeURIComponent(reference), "get");
      if (!Array.isArray(response.payment_links)) throw backendError_("PAYMENT_LINK_INVALID", "The payment provider did not confirm your booking reference. Please retry.");
      const matches = response.payment_links.filter(function(link) { return link.reference_id === reference; });
      if (matches.length > 1) throw backendError_("PAYMENT_LINK_CONFLICT", "Multiple payment links match this booking. Contact SK Bridal Studio before paying.");
      return matches[0] || null;
    };
    let link = findExisting();
    if (!link) {
      const payload = {
        amount: amount, currency: "INR", accept_partial: false, reference_id: reference,
        description: "SK Bridal Studio booking advance - " + booking.days.length + " day(s)",
        customer: { name: booking.name, email: booking.email, contact: "+" + booking.phone },
        // Customer metadata alone does not configure Checkout's contact form.
        // Reuse the validated booking details and leave payment-method selection open.
        options: {
          checkout: {
            prefill: { name: booking.name, email: booking.email, contact: "+" + booking.phone },
            readonly: { email: true, contact: true },
            hidden: { email: true, contact: true }
          }
        },
        notify: { sms: false, email: false }, reminder_enable: false,
        notes: { type: "bridal_advance", booking_hash: hash, days: String(booking.days.length), event_dates: booking.days.map(function(day) { return day.eventDate; }).join(", "), sessions: booking.days.map(function(day) { return day.session; }).join(", "), venue: booking.venue }
      };
      try { link = razorpayRequest_("/payment_links", "post", payload); }
      catch (error) {
        // Recover a created link after a lost response, without issuing another link.
        link = findExisting();
        if (!link) throw error;
      }
    }
    if (link.status === "paid" || Number(link.amount_paid) > 0) throw backendError_("BOOKING_ALREADY_PAID", "A payment is already recorded for this booking. Contact SK Bridal Studio with your receipt; do not pay again.");
    if (link.status === "cancelled" || link.status === "expired" || (link.expire_by && Number(link.expire_by) <= Math.floor(Date.now() / 1000))) throw backendError_("PAYMENT_LINK_EXPIRED", "This payment link is no longer active. Contact SK Bridal Studio for a new link.");
    const url = String(link.short_url || "");
    if (!/^plink_[A-Za-z0-9]+$/.test(link.id || "") || link.reference_id !== reference || !link.notes || link.notes.booking_hash !== hash || link.amount !== amount || link.currency !== "INR" || link.accept_partial !== false || link.amount_paid !== 0 || link.status !== "created" || !/^https:\/\/(?:rzp\.io|rzp\.pay)\/[A-Za-z0-9/_-]+$/.test(url)) throw backendError_("PAYMENT_LINK_INVALID", "The fixed payment amount could not be confirmed. Contact SK Bridal Studio before paying.");
    return { ok: true, paymentLinkId: link.id, url: url, amount: amount, currency: "INR", status: "created", amountPreset: true };
  } finally { lock.releaseLock(); }
}

// Payment receipts. Run once as the web app owner, then publish a new version.
function setupStudioReceipts() {
  const sheet = studioReceiptSheet_();
  if (sheet.isSheetHidden()) sheet.showSheet();
  SpreadsheetApp.flush();
  console.log("SK Payment Receipts: https://docs.google.com/spreadsheets/d/" + CONFIG.SPREADSHEET_ID + "/edit#gid=" + sheet.getSheetId());
  reportFiveRupeeReceipts_(getExistingResponseSheet_(), sheet);
  console.log("Remaining email quota: " + MailApp.getRemainingDailyQuota());
  if (!ScriptApp.getProjectTriggers().some(function(t) { return t.getHandlerFunction() === "sendStudioReceipts"; })) {
    ScriptApp.newTrigger("sendStudioReceipts").timeBased().everyMinutes(5).create();
  }
  console.log("Receipt trigger installed.");
  studioReceiptLogo_();
  console.log("Studio logo loaded.");
}

// Editor-only diagnostic. Keep payment references and personal information out of logs.
function reportFiveRupeeReceipts_(registrations, receipts) {
  const states = new Map(receipts.getLastRow() > 1
    ? receipts.getRange(2, 1, receipts.getLastRow() - 1, 2).getValues() : []);
  const rows = registrations.getLastRow() > 1
    ? registrations.getRange(2, 12, registrations.getLastRow() - 1, 7).getValues() : [];
  let matches = 0;
  rows.forEach(function(row, index) {
    if (Number(row[6]) !== 5) return;
    matches++;
    const id = String(row[4] || "").replace(/^'/, "").trim();
    const status = /^(pending|verified)$/i.test(row[0]) ? row[0] : "Check column L";
    console.log("INR 5 row " + (index + 2) + " | " + status + " | " +
      (id ? states.get(id) || "No receipt queued" : "No payment ID saved"));
  });
  if (!matches) console.log("No INR 5 registration found in column R.");
}

// Editor-only recovery. Never accept a recipient or a payment status from the caller.
function recoverWorkshopReceipt_(paymentId, amountPaise) {
  if (!/^pay_[A-Za-z0-9]+$/.test(paymentId) || !Number.isSafeInteger(amountPaise) || amountPaise < 100 ||
      !/^rzp_live_/.test(razorpayCredentials_().keyId)) throw new Error("Check the live payment reference and amount.");
  const payment = razorpayRequest_("/payments/" + paymentId, "get");
  if (payment.id !== paymentId || !/^order_[A-Za-z0-9]+$/.test(payment.order_id) ||
      !paymentMatchesOrder_(payment, payment.order_id, amountPaise) ||
      payment.status !== "captured" || payment.captured !== true || Number(payment.amount_refunded) !== 0)
    throw new Error("Expected a matching captured payment without refunds. No receipt added.");
  const order = razorpayRequest_("/orders/" + payment.order_id, "get");
  if (order.id !== payment.order_id || order.status !== "paid" || order.currency !== "INR" ||
      order.amount !== amountPaise || !order.notes || order.notes.type !== "workshop_advance")
    throw new Error("Payment does not match a paid workshop order.");
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const registrations = getExistingResponseSheet_();
    const row = findRegistrationRowByOrderId_(registrations, order.id);
    if (!row) throw new Error("No registration matches the paid order.");
    const fields = registrations.getRange(row, 12, 1, 7).getValues()[0];
    if (String(fields[0]).trim().toLowerCase() !== "verified" ||
        String(fields[4]).replace(/^'/, "").trim() !== paymentId || Number(fields[6]) * 100 !== amountPaise)
      throw new Error("Check registration row " + row + " in columns L, P and R. No receipt added.");
    const student = registrationFromSheetRow_(registrations, row);
    if (order.notes.course !== student.course || order.notes.registration_hash !== registrationHash_(student))
      throw new Error("The saved registration differs from the original order. No receipt added.");
    const sheet = studioReceiptSheet_();
    const status = function() {
      if (sheet.getLastRow() < 2) return null;
      const match = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues().find(function(r) { return r[0] === paymentId; });
      return match ? match[1] || "Review" : null;
    };
    const existing = status();
    if (existing) return existing;
    queueStudioReceipt_(payment, student);
    if (status() !== "Pending") throw new Error("Receipt queue write could not be confirmed. Check the execution log.");
    return "Pending";
  } finally { lock.releaseLock(); }
}

function studioReceiptSheet_() {
  const book = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  const title = "SK Payment Receipts";
  let sheet = book.getSheetByName(title);
  if (!sheet) {
    sheet = book.insertSheet(title);
  }
  if (!sheet.getLastRow()) {
    sheet.appendRow(["Payment ID", "Status", "Updated", "Receipt data", "Attempts"]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

// Both verification handlers already hold the script lock. Mail failures must
// never turn a captured payment into a failed checkout.
function queueStudioReceipt_(payment, customer) {
  try {
    if (payment.status !== "captured" || payment.captured !== true || payment.currency !== "INR") return;
    const sheet = studioReceiptSheet_();
    if (sheet.getLastRow() > 1 && sheet.getRange(2, 1, sheet.getLastRow() - 1, 1)
        .createTextFinder(payment.id).matchEntireCell(true).matchCase(true).findNext()) return;
    const data = {
      id: payment.id, order: payment.order_id, amount: payment.amount,
      method: payment.method || "", timestamp: payment.created_at * 1000 || Date.now(),
      name: customer.name || "Client", email: customer.email || "",
      course: customer.course, dates: customer.dates, sessions: customer.sessions, venue: customer.venue
    };
    const live = /^rzp_live_/.test(PropertiesService.getScriptProperties().getProperty("RAZORPAY_KEY_ID"));
    sheet.appendRow([data.id, live ? "Pending" : "Test", new Date(), JSON.stringify(data), 0]);
    SpreadsheetApp.flush();
  } catch (_) {
    console.error("Receipt queue unavailable for " + payment.id);
  }
}

// Embedded receipt-logo.png keeps PDF generation independent of website availability.
function studioReceiptLogo_() {
  return "data:image/png;base64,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NChFRVISUYaEQhRJlCFFNKz/+q3bue+91x3O2Wft8+x99u/7+azP+3bvdc4+Z6+9nj2s9Tz/939EREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREQxp5QqqFsZ3arrVl+3f+t2i24tdWuvWxfdeujWX7chug3XbWQqrd8/f9tKt5t0q/fPa5bTrYhu2aU/KxERkW/owFlYt5r/BGUE4tG6zdXtPd026va1bod0O6ViD++5R7ePdFuk25O63atbR92u162qbgWlv0MiIqKYUAlX1Q1166XbZN1W6rZbt9Oxj9GuwOfYqdty3abrNlS3trrV1a249PdPREQUER288qqEwN1Ht6m6faDbEZEQ6y0M+ERE5E0q4Tkznj3fp9tilXBrmiJzULc3dBuhEh45MLgTEZF7dKDJrtt1KmEy2dJ/AhG5g0GeiIjsUQm3zkfptloutpF2WCVMyOupW2XpfkFERB6ng0UDlXAFvkoweFHGftDtRd266VZBut8QEZEwHQxy6NZct2cVJ6752Re6jdHtct3Ok+5XREQUAyph+RiSqSxRMuu6yV14/o5Z9I11yyrd34iIyCI9sBfX7R6VkByFguOkSlh9cKduBaT7IREROaASsq8hicuHkhGFPAPr4Bfo1kS3LNL9k4iI0qEH6ny6dVUJKVOJ0oJZ80hhW0e6zxIRURJ6YL5Dt7dkY4S3HT16VC1btky999576oMPPlBr1qxR69evV9u3b1enTgV6KsEOlZAYqKR0PyYiCiQMwLqN0+1H0XDgE6tWrVLnnXdemu3aa681AT7A/lYJaXrv0i2PdP8mIop7KmGZ2TLRod+HcGWOwD106FC1a9cutXPnTrVt2zb10UcfqXHjxqncuXOrXLlyqf379zt6fVzllytXTt1www2qd+/e6oknnlBvvfWW+uGHHyx/kpj4SbfHdLtYur8TEcUVlTBLHQlfDogO8w6cPn3aE7e0cbsdAf2xxx5L9fdPPvmk+f2MGTMcvf7WrVvNvy9SpIgqUKBAsqv/+vXrq08++SSazZe0VrfOuuWQPg6IiHxLD6KVdJsvO54788Ybb6hLL73UBLR//etfqnPnzurMmTOi24NtQeBOzfz5883vn332WUevv3jxYvPvJ0+ebP77p59+Mlf/I0aMUPnz51dZs2ZVK1eudLr5XnBMt6d0qyl9XBAR+YZKKKm5VHb8dm716tUmuPXr109t2bJFvfjiiypTpkyOg6UNr776qtmmKVOmJPv5X3/9pT799FNVqVIlVbBgQROIncBte7w+7gSktGfPHpUzZ05VpUoVR6/tQcjt/2/p44SIyLNUQmWtNcKDddQQyPPly6f+/vvvxJ+VLVtW3XvvvWLbtGjRosRb4FmyZFHZsmUzQRYnGqG7CCtWrHD8+nfddZd5nd27d6f6++bNm5vfY7a9E3gun/JkxAMwi7Cp9HFDROQZKmHZ2Vbhwdma0aNHm+CFK19Yvny5+W9MTJMSuqXeqVMnNXXqVHNr/PHHH1djx45V3bp1M1fnOAlZu3ato9e/+uqrzUnBn3/+mervGzdubN7/l19+ifi1jxw5Yv7tjTfe6GjbYmCzbq11yyR9LBERidADYCfdUr+k8zEEoNKlS5sJYo888oiZPd6rVy/RbXruuedMUJw3b16qvz9w4IAJ6Jdffrmj1y9evLi5bZ+ar776ytwRwJwCJ0J3FyZMmODo38cQ1rQjzWxm6WOLiCgm9IDXQbevZMded2H5V6lSpUwgQnBPemX6/vvvq3feeSem2zN79myzLXien5arrrpKZc+ePeLXPnnypHltnLhg2RpOXh599FE1ffp0NWzYMFW0aNE0n6+Ho2fPnsnuePjAHt3u1u1f0scaEZEr9ADXVrftsmNtbOB2dubMmdWdd95pZniXKVMmcZZ3hw4dTCKXWEJwRVB8+eWXU/39t99+q/LkyWOe9Ufq888/N6998cUXmyVqxYoVS7ZsrVatWurtt992vO248sfdg7Ru52cEE/+wfFAAyrpeL33cERFZowe1Vv8MboGAyWUIZLNmzTL/jTXaoSVsPXr0UJUrV1bdu3eP6TY9/fTT5v1vuukm1adPHzVgwAA1aNAgdc8996h27dqZgInfz507N+LXXrBgwTkz6H/77TfzWXFSg1vuTh08eNC8dtOmTR2/Bk4msHQO2yOUDQ+TJy6RPg6JiBzTg9g1KmHCUKBg8lbVqlWT/eyPP/5Qo0aNMhPHEKAmTpwY021auHChql27tqpRo4a5kr7oootMZjdckeNnuJPw4YfOCtOFJgG+++67yX6OYIxb+DhhcOqFF14wrz1p0iTHr9G6dWvzGjly5Ei8k4BHAk4m6EXhL93m6HaB9HFJRBQ2PWiV1i31e7sBUK1aNdNSOnTokLl9jKvW0Dr133//XWAL7erYsaP5PHv37j3nd/379zdL45Bm1omuXbua19682dl5IZbJYUIeTloQwHHXpF69euY1MbMfjyJiDGkDxyjmiyciL9ODVM5/BiuRB5Ze0bdvXxMwBg4caALRpk2bzPKwkiVLmpnvX3zxhXrooYdU9erVHT8X9hJMisNzdDyrTgm53HFl3LJlS0evjTsIhQoVSramPxKhRw0pM+Rhexs1amR+N2TIEEevHSUUFeqpWJudiLxGJawlF8m1fvz4cZOj/LrrrlMVK1Y0rW3btjGfSR6CAIdnvkknhuFWO7YpafETyVSwsYSrczxnP3v2bET/bt++fea7c3oyAHXq1DHfPZYSpoSTqdtvv928x5tvvun4PaKEpW7XSB+/REQI5LV1Wyc1Gr700kuqcOHCZlDGZLNbbrlFXXnllWZmOX6GAVsqcH7zzTdmqRZymsf4eW1cmDNnTqrpasOFEwn8+9tuuy3Nvzlx4oSZEIjZ+cIW6Xah9PFMRAGkB59cKqFYhZjQ2mrMIE+5RhmJUkJXybgyJv8JPZvfvt3ZSkc88gjn6rtVq1bmOT9m5gvDBtyvWzbp45uIAkIPOI10c1Y42xKsm0Yu8po1a6Z59YuZ5ddff70Z1KPJU04yEGCdVmjDvsd6eGSww/9Pz9133236CCYtegQS09wkfZwTURzTg0w+3WYLD3YGCp1gEM5oqVXotmv79u1jtGXkBaFysYMHD87wb/GIBieHkT7jjwGk1isnfdwTUZzRA0sTlTAz1xOQcxzLjsKZ/Vy+fHl14YUXxmCryCtatGhhAvqXX36Z7t9hxQFutyPhjked1O1u6eOfiOKAHkwK6/aS8KB2DiQHQTrVcCD4Y7kYBQNmtGNSJJbLTZs2TR07dizVv8OEuFAGP6dJdWLoDd2KSo8HRORTegBprttPwgNZqrCGGMuRMCinB1fwWMfstNIX+Q/6BHLpI7kPgjWy1WFiJJbOIQ3tjh07TIIZrHG3vQ4ddwScrpkPA+6Qsf46EYVPDxq5VUKaSs9CKU0Mxkgckp7XXnvN/N0DDzwQoy0jL9m4caPq3bu3eTyTNC8AGparRZNSNimsaceJQWjVRUYT8aL0jG65pccJIvI4PVBcpts+N0ejEKQ9/fXXXx39W6T0xPrzAgUKmOegqcHV2Pnnn2/+Lq3brhQMCLjr1q0zqV4nT56sli5dai03AHLWN2jQwARzPNrBnaMYwEz4q6THCyLyKJWQtjUmdu3aZSarYa2wU6+88orKkiWLqaSFW6zff/+9uTLCayO1KsqB5s2bV3388ccWt5zof1atWmWWx2GWPArJoMgN6r/HCPIGP6xYd52IQvSAUFG3z2M1CgGWCKHiFyYv7d692/HrYHkScqSnvJ2KhjXoGc1yJnICz8mRnx+FdnBiumXLFvPzxo0bmwI8MYaasKWkxxEiEqYSCkSIWLJkiQm8WGIUjdOnT6tXX31VDR061FzxozSm0+peRBnB4x6kGEbfxf8mfZyDFRV169aV2KyfFXPCEwWTPvizKA+UOEVBFQyMuHVJ5HUbNmwwyyXRZ7F2PeWMdtSYx1W6ENyCx5T986THFyKKEX3AF9DNWYJsy3CrEok9atWqlWr5TSKvmDp1qqmtjjkbodKrqK2+Zs2axL/BnA0PZCV8W7eC0uMMEblMH+jVdTsuPOAk061bNzM4otgKkRf16NHD9NEaNWqoPXv2mJ8hz/xll11mft6sWTNT9x7/H8vkPOBb3apJjzdE5BJ9gHeTHmVSg6IYmJGOQhqoJU7kNT/99JPJeXDq1Klzfrdo0SIzwTM0GfP+++8X2MJUYWM7S487RGSRPqjP022u8OCSrnHjxnltMCQKG5ZLYtY7+jAmZUbDhUdPz+qWQ3ocIqIoqYTJbxtsjxC2IckMJhshTSdKoxL5zerVq608Oho5cqS69dZb1c8//2xpywwkYygkPR4RkUP6AM6h22Gbo4KbFi5caAbEdu3aSW8KUcSQ6Aj9F0sonVq/fr1JloTZ8rYy2SWxV7fK0uMSEUVIH7gFdXOtSgRgUlC/fv3M8h00XFns2xdd1thrrrnGTCpyscAFkSvmzJkT1RJMpEGuWLGiSVazdu1auxv3P6hmdL30+EREYdIHbHm3RgNA9rWGDRuawQt5q5GpDZPa8N9IgYmSlU4h5zaRH+HZ97PPPps4Cz5SodUew4cPt7xl58BB1kN6nCKiDOgDtaGbIwHW4uI5N4pQIHCHbgtiUhBuNV544YVmUMLARkThQQpjHDdYBudypbakcOadVXrMIqJU6IPzDreOfEzQad68eWK6yyNHjqT6d998840pToEEG2n9DRH9z48//miOGdzdQoXAGONkOSKv0Qela+u99u7dq0qUKGGCOUpPZmTWrFnmb7GMh4jSF8oLj9KuQnbqVlp6DCOi/zPB3NUUa3g2GEp1OXPmzAz/HslhMFP35ptvdnOziHwPj61Cd72EYTZrRemxjCiwVELCmKWxONpRa7xQoULmtuCOHTsy/PuCBQuqa6+9NgZbRuRPX3/9tTmecLsdt9094JBiUCeKPX3gZdLNtbUtqQmVO0U+aySCScvhw4dNwZUuXbrEcOuI/KV+/fpezI6IoF5FenwjCgyVkP0t5rNnAGvEMQhh/XlasB4df/POO+/EcMuI/GXz5s3qkksuMcdKz5491W+//Sa9SSFHdashPc4RxT19oGXT7QepI/306dOqWrVqZhBauvTcu/3vvvuuWZvepEkTga0j8hccTwMGDDDHU6VKldTGjRulNykEVZKYVY7ILfoAy6XbMeEDXW3btk3lyJHDrEU/ePBg4s9RjQrBvGbNml55JkjkCytWrDArSXD8jBkzxisJlhDUq0qPe0RxRx9YhXT7VfgATxSanXv99debZ+ZNmzY1/43/PXHihPTmEfnO0aNHVZs2bcxxNHeuZ4ojYrJMJenxjyhu6APqQpVQ29hTWrRoYQafXLlymexx4axRJ6L0vfXWW26UUI3Gad1KSY+DRL6nD6TS/xxQnoPscUj1evHFF6stW7ZIbw4RuQdjUEHp8ZDIt/QBVEolPMeyCrfLhw4dauW1UKjl1CnP3TwgIvswFuWWHheJfEclBPOfbR+RKPxQt25dc6t89OjRtl+eiOIbJuWyoAtRuPQBU0K3w24dkZh8g+QwCOpPPPGEW29DRPHpe90yS4+TRJ6nD5Siun3n9hGJZWVY94qgjmIqREQR2K5bJunxksiz9AFSULevY3VE7t+/X5UpU8akaX3ppZdi9bZEFB9QevU86XGTyHP0gZFbt002j7ZwklPs2bNHXXDBBSahxerVq22+PRHFv5elx04iT9EHRU7dPrF5lKF4CpK8PPDAAxn+7datW1Xu3LlV6dKlTSpKIgoOC2veJ0mPoUSeoQ+Idy0cl8kcOXJEVa5c2TwjnzBhQoZ/j7/B3/LWO1FwIMtj7dq1U63LEKHu0uMokTh9IEyycFym6sCBA+YZOQL11KlT0/3bb775xvzdsGHD3NocIvIYpGmuU6eOypYtm3rvvfeifbl/S4+nRGL0AeB6wfDQM3IE6+eeey7Nv0MpR/zN+PHj3d4kIvIQZHysXr26ypkzp415NBdJj6tEMac7/r8tHIth2b59uypcuLDKnDmzWrx4cap/07FjRxPQkfmNiIIltIw1T548at26ddG8FB7IM0UsBYfu8FVUjCunff755ypfvnwqS5YsasqUKervv/82Pz979qwaNGiQCeb9+/eP5SYRkUf8+uuvqmHDhmYc6NGjR7Qvh3KL2aXHWSLX6Y5eWLf9UR+BDmzcuFEVLVrUHLTlypUzs+BRgxn/3aFDB6/UYCaiGMJz9Hr16plxoGvXrrYqve1VzCZH8Ux38By6bbBxtDiFW2s9e/ZUxYoVMxNhMCHm+eefl9wkInLRkCFDVJcuqU/XwfNzzHJHMO/Tp0/inTtL3pIec4lcozv4mzaPFiKijDRu3FhVq1btnJ8fOnTI/BzBHEHfJROkx10i63THHuHWEUNElJZHHnnEBO3169cn/uy7775LrOUwYsQItzehlfT4S2SN7tD1bB4dO3fuVL/88ovNlySiOIWxokKFCqpAgQImuKNh1QuC+cSJE2OxCWd1qyg9DhNFTXfkQrodsnVk4Bl4qVKlzG00IqJwIHFUqGQyGla8vPDCC7HchG91yyM9HhNFRXfi920dEWfOnDGzUZEAYtMmq3VciCjOYRXLqlWr1JIlS8zMdgHIWsOZ7+RPuvNmXBklAlhSgrPrRYsW2XxZIqJYmS49LhNFTFl+bv7EE0+YYN69e3ebL0tEFGs9pMdnorApy8/NUTQBaVsR0HPkyMGKaETkZ0d1Ky89ThOFRVl8br57924zOxUTWt5+++3E2an33Xef7SQQRERhQTY5VHBE6miHPtYtk/RYTZQu3UmH2jposNzk4osvVkWKFFH79u0zP9u7d29iMohmzZpx+RoRxRRW2lx33XVmDOrbt280LzVUerwmSpPuoLUtHTPGmjVrzNV5ypKGJ0+eVC1atDAH1CWXXGKWpBARue2jjz5KLMeMehD434ULFzp9uTO6VZcet4nOoTtmdt12Wzty/pHW8hLcbn/ggQfMAVWoUCGzHIWIyC2PPvqoqdaIhv+P2+3169c3JVeR7MqhLbpllR6/iZLRnXKSvUMnfDg7xrp0HGR4pkVEZNPx48cT7wgWL17c3DkMOXDggHkkiDuFv/32m9O3GC89fhMl0h2yoY0Dx6nPPvtMlSxZ0hxwmBFPRGQDEliVL1/ejC25c+dW+fPnV3v27En2NxhzMmXKpDp27Oj0bVCv9SrpcZwIwTyvbgejO2yih8pJEyZMkN4MIooTs2bNUtmzZzfBHI/3cDWOK/RLL71U/f7778n+dtSoUebvZs6c6fTt8Lgyl/R4TgGnO+Gz0R02RETeMmDAgMT5OcuXL0/8OebqICdGygRXWMbWtGlTNWPGjGje9gnp8ZwCTHfAW6PpvUREXvTWW2+ZgJ7abfSxY8ea3z3//PO23/ZP3RpIj+sUQLrjFVEJGY+IiOLOsGHDTOCeN29esp9jhU2TJk3MM/XDhw/bftuvFWe9U6zpTve67Z5MROQVqM7WqFEjs4pm27ZtyX73888/m6t4l4yUHt8pQHSHa+ZWTyYi8gpMtj3//PNV5cqVTUKrGEHCmVrS4zwFhO5s38WqZxMRSUKmSkyEa9u2bSzf9nPF2unkNt3JHrTVY5GyFZmWpkyZYusliYisGz9+vHmePn/+/Fi+7QDp8Z7imO5gJW311P3795ucyJhYEuVSDyIiV2EiHDJRplx/7jLc4y8hPe5TnNKd61UbvfTMmTOmHCrWeO7YscPGSxIRxaMF0uM+xSHdsRrZ6qGTJk0yt69Wrlx5zu9w5X7vvfeqNm3aqDlz5piEDUREAVZXevynOKM71Z4Mu12YUMigYcNz079jGUjevHlNsA+1Ll262HpbIiI/+kR6/Kc4ojvUvTZ7JwJ1v379kv0MWZdQMa1UqVIm1eIPP/ygmjVrZv72yy+/tPn2REQxh8eLUdSbaCsdBygO6I5UXLdT9rq1MgUOLrroInX06FF1+vRpNXLkSBO4L774YvX9998n/t1HH31kfr5kyRKbb09EFFMo7IKLlVy5cjkts7pPt7zS8YB8TneiOXa7tlKPPvqoCdT58uVTBQsWNP8fy9eQfSkpLBHB77Zs2WJ7E4iIYgIXLlWrVjVj2bPPPhvNS7FuOjmnO1AlO136XM8884yqWbOmqlatmil2cPbs2WS/x2S42rVrmwxNRER+dOrUKVWvXj0TzC2Ud8aaudLScYF8SneeRdF3aWfuu+8+cxC8/jpTxhOR/yAXfGge0D333GPrZbmMjSKnO041Wz0wEni+1Lt3b3MQ9O3bV2ITiIii1rVrVzOO3XHHHSYxjUU1pOMD+YzuNG/b7IHhOHjwoCpWrJg5CAYNGmT7ICAiionQHcabbrrpnMeJFrwuHR/IR3SHqW+7B4Zr8uTJ6pNPPpF6e8/DSQ4a5hjglt4ff/xxTsPPvXYyhO3Btnltu4hse+qpp0wwr1u3bqoz2vFcfcOGDSZx1ptvvun0bRpIxwnyCd1ZNkTToSk6ONiffvppNWDAAHX77bebFQDly5c3SXcqVKigrr32WtWyZUt19913q8GDB6sHHnhA9ezZU7Vr1041btxYXX755Satbvbs2c3EQiTneeKJJ8wywF9//VXkM7344otmkENBHqJ4tXDhQpUpUyYzmffw4cNq9+7d6rXXXlOjRo1SrVq1Mst18ftQ4qz8+fOrEydOOHmrD6TjBPmA7ig3We7jlA6crS9dutQ8YgjNhg0t6bvhhhvMGv1ly5apPXsiT9SH+s2bN29WixYtUgMHDjSvnzNnTrOyoFOnTmr27Nkxq/GM5ToM6BTPUDs9a9aspp+XLl3arDlPmvUSJ+UtWrQwx/Rll11mfvaf//wnmre8STpekMfpTrLVUv+mNCCoPfbYYyZgJz3gy5Yta2bD4kraTe+99565+sfVPt4XM3FffvllV98TExwZ0Cne3XLLLSpPnjzqqquuUj169FDTpk1Ta9euTXbiHLolj+COx2NR2CwdL8jDdAe5LdoOTalDcgmUib3yyiuTBXG05s2bq9WrV4ts1/r1680t+Rw5cphb+t27d7c+hwGDWeHChRnQKe4h82V680QWL15sbrk3aNDA/K0FzaXjBnmU7hxf2Ohh9D+7du0yz7ZTBnE0PAP/7rvvpDfRQNDFXQM8e8e24bY8nuP/8ssvUb82ThJCn5kBnYLqgw8+UNmyZTPH1rFjx2y97GbdMkvHDvIY3Smus9XDSKlvv/1Wde7cOdVAfvXVV6utW735ZAOzcseNG5f4/A/P3Fu3bm3S8DqZUPfwww8n++zxFNCxj1etWuWrtm/fPumvLZBwvGNeDPK5J61XYQkLt1ByulO8Z7uXBREmuQ0ZMiTVQI6GWvB+8PXXX6vq1asn2/bcuXOrPn36qBUrVoT1GjgxSPn54ymgjx8/Ps397NU2evRo6a8tcHAXrkSJEubuFyqupQZr1VGzwuGJ/jrp+EEeojtEnWg6LCVYuXKlKleuXKoDacmSJdWmTZukNzFimNiTVnCoWLGiuvnmm02QHzFiRGIbNmyYqlGjRqr/Zu/evdIfyRrctbjmmmvM89DQBEMvNiRrqlKliln+OG/ePOmvLVBQcArfPe50heamYJnahx9+aHJu3HXXXerSSy81t+KxrxD4HVZjaygdR8gjdGdwd4pznMNVOSaWpTWgotIS6rv7FRJg2AouTpbf+cmaNWvSPQlys1WqVMnkI5gyZYq5i7J//37pryPQzpw5Y2a7Y9/gMdttt912zgk/ckXUqVPHzKfBfsOMePw7B5ZLxxHyAN0RLrLcjwMFt6ZRxz2tQfaKK65Qx48fl97MqK1bt04VLVo06qATT7fc04MMYLEI4rfeeqt64YUXzik9TPIw2x3Hf2hfFShQQDVq1MgsTcWdki+++MJkT7T1drpVko4nJEx3gmds9aigWbJkyTnJI5I23EqLVeKWWMAAhDW2vEIPz/Dhw10J4lgCiNu18dS34tWXX35pMsXFaDLiXOl4QoJ0B7ggFr0sHmFyW3qDLlI8xsOVeUq4pcyAHh6sM8YtVVuBHK+FLGNS6XvJ83C5X0I6rpAQvfMnSvdAP0Je5owGX+Rjj1dvvPGG46AUlFvuIai2ZSOY4xlsPE0oJNeMl44rJEDv+Jy6OZpOGWTpLUkLNRRLiXcTJ05kQA9Dr169og7mjz/+uPTHIP84qlsB6fhCMaZ3elfpnuc3zzzzTIaDL2axBkVaiXMY0P8HS/qcBvIiRYqwlDA50Vk6vlCM6Z3+qXSv85PPPvssrEE4ivrGvoNnxFgqFUmQCtIzdMBcCifBHOlBDx48KL355E9MNBMkeodXle5xfoIlQUgMk9EgjCQjQYNkOQzoqZs7d67jYM5laBSlmtJxhmJE7+wZ0r3NT5ANLZyBWKpimrSU+doZ0JVJ6pI/f/6Igzky7KEyH1GUpkvHGYoBxclwEXn++efDGoix5jzIwk19GpSAjv4QaTBH2s9Dhw5JbzrFB6xtzCUdb8hleif/R7qn+cXhw4dNjfBwBmME/iB79913GdD/0b59+4iDOfpZWoU7iBzqLB1vyGV6J2+T7mV+0bZt27AHZBt1w/3ulltuyfB7ivdZ7qgh7+S5eVAf11DGfv/9d5PQyQFOjotnegdfbrmvxa2dO3eG9VrpggAAIABJREFUPRi3aNFCenM9Ydu2bYEO6Fhi5iSYL1iwQHrTyYMw4RTLHpEDHtXYHE6U5OS4eKV37hzLfS5DGKxat25tSgb6SadOncIekKdOnSq9uZ6R0dr0eL3l/v333zsqXoNys0Qhx44dM1XXks7BKF68uPlf5O934AnpuEMu0Ds2u24xr+aAWtFYi+snSLEZyaCMAgyU4LvvvgtkQHcyCa5NmzbSm00egKps77//vurQoUNi7v+sWbOqli1bqrfeekv9+eefqlatWmYFhAOYZXmedPwhy/RObW2j802bNs2sr0UN8IyEbls/8sgjNt46ZgYNGhT2oJwvXz7pzfUcDERBCuhOJsHhRJeCDXd1xowZk6xGOkoxY4Ik6qMnhat2/N5hjYiG0vGHLNM79dVoO+Bff/2lzj//fNOxsMa2d+/easuWLWn+/cCBA9W//vUv9eOPP0b71jGF8pThDsyXX85pCSnhaiMoAT000EbSKleu7LtHUGTfnDlzTH9ASWIE8FCaX4yrCOq//fa/1cW4FY+r9x49ejh5q7nS8Ycs0js0t5UeqBLOKkePHq3KlCmTLKjNmjUrWVnHM2fOmFzUrVq1svXWMfH6669HNDi3a9dOepM9Ka116fEU0J1MgsPJ4oEDB6Q3nTwA4yWCOeadJPX555+bvoI7oUnhljzuCIZzdzQFLMH5l3QcIkv0zrwrmo6XGjz3Wb58ubm9iqvw0Jlm9+7d1caNG9XChQvNz9555x3bb+2q5s2bRzRA33vvvdKb7EmoEJba9xUvs9ydTILLkSOHqQlAFIIr81y5cp2z7BXPzFEyN6nQna958+Y5eavm0nGILNE7c4XjHhcG3FIfP358sqsyDF6lS5c2t+n9JDQpJdw2fPhw6U32JCTliecrdCeT4DDBiSiptWvXmr6BSo5JhfIZfPXVV4k/w0UU8vxjrHXgdek4RBboHVk0qh4XgdBsTSRkwbrJhx56KFZvbYWTW6gPPvig9GZ7VtOmTeMyoDuZBDdjBssnUOowEa5u3brJfhZ6Zv7kk08m+3kUF0hndcsjHY8oSnonDnDaA6Lx008/+a7IxLhx4yIeqHmFnrbFixfHXUB3Mgnunnvukd5s8rBHH33U9JOUy1/xWMeyztLxiKKkWPc8bI0bN454sO7fv7/0ZnsaHr3ES0B3cgcHlfqI0oNHlpiHFIMTv+XS8YiioHdgGbd7SDxxkukLGeUobSlvT/s1oDuZBIfn7A5mJFMA3Xbbbaa57IxuWaXjEjmkd14ft3tIvDh58mTEwRzt1ltvld50T1uyZElcBPRIJ8FhQuiRI0ekN5t84uzZs7F6q5uk4xI5pHfe0lj1Er9bv369o4DesGFD6U33vJw5cyZ+X35cttalS5eI+gSKaezatUt6s4lSM106LpFD0j3HT7C200lAxwxVSh+eI/v1Ch2FdyLtE6GMX0QehJl2zO3uN3qnXS/dc/xk7NixjgI6Gp+Tpg9Lb/x4he5kEhxLoZIP1JWOTxQhvdMele41foIylk4DOq/I0hdKZemnK3Qnk+BwUkjkA+Ol4xNFSO801vSMwLBhwxwHdId1igMF6S39dIUe6SQ4rnYgH9kpHZ8oAnqHXSDdY/wmkpKpKVvHjh2lN9/zkJfaL1fokU6Cu/56Pt0i3ykjHacoTHpndZPuLX7z3//+13FAR1U5Sl/fvn19cYU+bdq0iPY9SqEmrTJI5BOdpeMUhUnvrFdi0SP279+vli1bpiZOnGiuUpHu1a9QNc1pQEdj4Y30hdJbevkKPdJJcMWKFWMpVPKrudJxisKkd9ZJm3seCTJWrVqlnnrqKfWf//xH1atXz9TlTTq4lSpVyuZbxlw0k+LQWrduLf0RPC20LNCrAT3SSXCYE7B161bpzaaAQp2MV199VfXp00dVrVrVSZnqfdJxisKgd9RlNjrMkCFD1HXXXWeuQpIOZJkyZVJly5Y1/x/ri+fOnavWrVunTpw4YeNtxaAkYTQBHc1vxWhiaf78+Z4O6JFOgnvvvfekN5kCBPXSly5dqgYOHGhqpWMcDvXFPHnyqDlz5jh52TLS8YoyoHdS1Bn+keUKHSV//vyqTZs2auTIkWrhwoXmiuT3339XGzZsML//+OOPo30rz5g5c2bUAZ2lVP0p0klwOIklchNyW+CkEatvUFo1S5Ysif0PBY9wsfXwww+beup//PGH07fpLB2vKAN6J70WbWc6fPiwuvzyy03nGTVqlKlznhSuZnPnzh1NR/IcPAOPNqCjuVDykFw0ffr0iPbv0KFDpTeZAgCPN0N9LmvWrGaVCB4LfvDBB+rMmTO23maudLyiDOid9LONPY0rcaytRYdCAZKkt9RvuOEG1aRJExtv4xlbtmyxEtBRXYz8IdJJcC1atJDeZAoI1EZHnxs8eLCbmSj3SccrSofeQZVt7/FJkyapzJkzq0qVKqkdO3aYs0MU23j88cdtv5UonLDYCOhoH374ofTHoQygBnUkk+Bw25MolooXL67uvPNOt9+mjHTcojQol9afr1ixQhUsWFDlzZs3cXkXrmjjTZkyZawEdEwk9PMSviBAgA53f1aoUEH9/LOVG19EYWvXrp0qUaKE22/TWTpuURr0zpnn1l7H7ORq1aqZAQ5LdmJYvzdmmjdvbu0qvVGjRtIfh9LQs2fPsPcjSqHu27dPepMpgJ555hnTB3fu3Onm27CcqlfpnbPXzT2PjFgtW7Y0nezaa68169PjiY2la0nbQw89JP2RKIXZs2dHtA9ZeIek4CIKfRAlfF20TjpuUSr0jinu5l4PwYx3BCp0NCSTweSNeLFp0yarAR0NCVXIGz777LOI9h0SdxBJKl26tLmIchFm3OWQjl+Ugt4pbdzc6yktWbLEJDSItwQbyMtuO6izRrY8TIK74IILwt5nSFVLJA2ZObHKyGWsj+41eqc84vZeTwlX56dPn47127pqwIAB1gM62ssvvyz90QItVO0tnNa9e3fpzSWKpR7S8YtS0DtluXSviAdfffWVKwEdbfjw4dIfL5CQ7zrcfcRSqBRAnBjnNXqnHJTuFfHiqquuci2oI2Ujl0DFDtK0hrtvsIqDpVApgDZLxy9KQu+Q/NI9Ip68/vrrrgV0NDzLZblV90UyCQ7rfQ8dOiS9yUQS/lKcGOcdemdcK90j4s1FF13kalBHQ8lVTNYi+3AXJNxJcEiYhCyIRAHGiXFeoXfGAOneEG8wi9/tgB4KJpMnT5b+uHEnkklwq1evlt5cImmcGOcVemc4KoZL6cPz7lgEdbSqVauauvIUvf79+4f9vXNJIZHxhHQco3/onbFRujfEI6T8xBV0rII6GurP79+/X/qj+9YLL7wQ9nfN+vVEiZZLxzH6h3RPiGduT5BLqyGhBAN7ZLZu3Rr293vzzTdLby6Rl+yTjmP0f+6UTKXkhgwZIhLU0bp06aJ2794t/RV4HqrbXXjhhWF9p7Vr13azxjSRqL/++svJ8ss/dcstHc8CT++E5jY7w/bt21Xfvn1VzZo1TQ10TC4aMWJE4Jf03HjjjWJBHe2mm25Sb775pvTX4FkNGjQI63tEbux4KypEwYNql0iCheWvmFTbr18/c9cJY3bWrFnNfztQUzqeBZ7eCf+11Umeeuop0xkw8KFsJAa/0H8jb/vChQttvZXv4Iz30ksvFQ3qoYA0duxYBqUk7rnnnrC+O/RhLk8jP/r4449Vjx49TCbDsmXLqsyZM6fax4sVK6bq1aunJk2a5ORt2krHs8DTO8HKmqfFixebDoFsWatWrTJV1QC3Jp977jnTUbJkyRJ3xVgigdu65cuXFw/qoXb77ber999/X/prETV//vywvy8uTyO/whgc6sd4tNSwYUN19913m5LPGLs3b96sTp48Ge3bjJSOZ4Gnd0LU92Fx+wZXfhUrVlRHjx5N9W927typ8uXLp6pXr54Y7IPou+++M89gpYN50ob9NmHChMCllN2yZYvKkSNHWN/Riy++KL25RI6tWbPG9OOlS5e6+TYLpONZ4OmdEHVBcjybRWfJqCIYnqXj77744oto39L3MAtdOpCn1lq1aqVWrlwp/fW4DieeZcqUCes7GT16tPTmEkUFc5jQl59++mk332addDwLPBt7EbO48aw8o1KoGzZsMJ0Kt39ImYNLOoCn1fBoALfj4vVZe7iT4LCunyge5M6d25R3dtE+6XgWaHoHFLOxF5s0aWJupWcEt5sxSM6Zw8R0Ie+8844qWrSoeABPryFn/LJly6S/KmvCXUbYqFEj6U0lsqZGjRqqadOmbr7FH7plkY5rgaW//Lo29iLSjjZvnvHqNzxHx0AZ5NnuqcGz62bNmokH7owablGPGTPG1wVhXnnllbA+a+XKldWJEyekN5fImpYtW6oqVaq4/TZlpONaYOkvv52NPYhbOVj6kxFc5WGw/OSTT2y8bdx5/vnnVaFChcQDdzjttttuc3uCjXXIBBfOJDjcMfn222+lN5fIKtyZypYtm0kc46KG0nEtsPSXf1+0ew9LsTAIIoHMI488ohYtWmSelaf27HXq1Knmbw8ePBjt28YtTNbq2rWreMAOt6HE6PDhw9WBAwekv7p0HT9+3Ky/zejzZM+eXX3++efSm0tkHSYv33nnnTaWp6WHa9Gl6C9/erR7D+sX0xocceV+ySWXqFtuucVkj8MzSZwhBnnZWriQxQnPrqUDdiQNjw28mmY23Ex9frvrQOQxA6TjWmDpL3+xjT2I5DFI+fr222+rKVOmqMGDB5tgVKdOHVW4cOFkA+ZFF11k4y0D4+uvv1adO3cWD9aRtF69ennqlvWwYcPC2u7p06M+vyUKOpZRlaK//FWx2MNIe4q157jlg+pjlDGkGH322WfNenVk35MO0k7aHXfcob78Muo0B1EJZTAMpz322GOi20oUB16XjmuBpb/8rdJ7nxL88ssvZo7BrbfemnhXA9n32rVrpx5//HFzKxhX64cPHzbPrJErXzpgh9swgQ5Z2WJt27ZtYWeCCzWcRBGRY0wuI0V/+ZydJmzdunVmogomYyGg4Dk0Eu/88MMP6f473PVAoA+35KcXWvfu3dNMDWwbJsGVK1fO0Xa++uqrMdlGoji0UzquBZb0ng8qZNSbOXOmKTGLAILqRsgV/ttvvzl6PZRAxFWwdMAOp+HuQywSC6FcbDTbuWLFCte3kSgOHZKOa4Gkv/g80ns+aL7//nt13333Ja41RzlDm3nt8frIOx7O8izphmpPeITghgceeCDq7cuVK5f69NNPXdk+ojj2u3RsCyT9xZeR3vNBgYxj3bp1M4Hi/PPPN7WGjx075up7okwtCq1IB+6MGqq82YTCMra2rWDBgmb1BhFFJLt0fAsc/aXXkd7rQYClfCVKlFA5c+Y0aVOxxC+WkFb2iSeeMMsFpYN3Wu2KK64wdxdswGOLq666ytq2FS9eXO3du9fKthEFRHHp+BY4+ku/UXqvxzNkY7rrrrtMUMCVMmanS0PKXWShi3TmdyxasWLFzARBGzAhLjQ/wUarUKGCr/PXE8VYZen4Fjj6S28vvdfjFQITCplgadmCBQukN+ccONmYPXu2qlWrlnggT9lsfV84gUIgtrVdyAWAEwUiylBd6fgWOPpLv0t6r8cjFFhBAEAFOpSL9To8cw43LWqs2sSJE618tv3791td1le3bl3HKxGIvAB1NnB8Pfzww2rkyJHq/vvvN0VbUCe9d+/eZmkpMlN26NBB3X777erpp5928jaNpeNb4OgvvbvlvhJ4I0aMMAP/zTff7HYBBOuQ0a1Tp07iwTzUsMbeBuTEL1KkiLXtaty4sZXtIpLw6KOPRtTfkSPDgebS8S1w9Jfey3JfCTQsQcMBgDNcP8NtZeTjRz1w6aD+zDPPWPlMyFKXL18+a9vVpk0bK9tFFGtPPvmk6cNInvThhx+aeTW4asfPBg0aZIor4c4iElthIq3Dvs6Ka7Gmv/R+lvtKYLVv394cELhCjydvvPGGKbAjGdSXLVtm5bNg4LI5GRA59on8Ztq0aab/pixhnSlTJnMbPqnq1aubhFUOdJaOb4Gjv/R7HPeKf/zxxx+mBjqKWuDMD1d2qFg1a9YskxMbz5NfeuklUyMdZ4QIEH/++We0b+spyKuOA+TBBx+U3hTXvPvuuyabnURARwleW8l3cHJgc9uQZ5/ITzA2o++mrIaIstYpL0hwMo/S1w50lo5vgaO/9CFOO0UI8olHOgjG06QiJG/BZ0JVsSBAOlSba7zDbbj9b0sk1dfCaXjUQuQX8+bNM/12165dyX6OE2dksUzqyiuvNBNmHeghHd8CR3/p92W4WzKAq+133nnH5BJfsmSJuQrH1TjykuPqHFfpOCPEVTtmS+IqPl6u0HHLCsvS6tevL70pMbd8+XJVo0aNmAZ1PN+zBUv2bG4bZgsT+QHumKLPpsyAiKyIgwcPTvazBg0aqEaNGjl5mwHS8S1w9Jcev/eIYwBnrnny5PHF0jS34OQtlhnobJZgRfY8m9uGZ5NEXvfKK6+keiwhsROWriV1/fXXm0dtDjCgx5r+0kc57hUBh2phOChw+4qUyU0fKv/qZrvsssusbreNIi5JG+5MEXkZ5jGhr27cuDHZz/Hf+/btS/azLl26qJYtWzp5m6HS8S1w9Jf+cIa7hc6BoiqoloZnyfQ/mGSDM3q3g7rtoNmrVy+r2/fmm29a3T4imw4dOqRee+01t4tDjZSOb4Gjv/TRbu7ReIVsSqmd4VICrHRwM6Bjoo5toWWHttqqVausbyORj4yUjm+Bo7/0EdJ73W/27NljBuzWrVtLb4qnYc03qpS5FdQ///xz69vctGlTa9uHynqspU4BNlI6vgWO/tLvl97rfoNZoBiwN23aJL0pnofiKLVr13YloOMuiRsaNmxobRvz58+vtm3b5sp2Enkcn6HHmv7S75Xe636DpR0O12UG0okTJ8xENtsBHcsF3YAcCTaX4xUtWtTc1SEKGM5yjzX9pQ+U3ut+giVaGKSx5p7Ch+RDWKtvO6gje50bfv75Z1WlShVr21myZEn1/fffu7KtRB7FgB5r+kvvL73X/QSlBLHunCKHynMXX3yx1YCecs2sTQjACMS2thVr9V2eVUzkJcwUF2v6S3fnQWScQmGPu+++W3ozfAsJeGyWMb3kkktc3V7cKsctc1vbi0cP8ZT2mCgdnaXjW+DoL/0u6b3uF0hvi0GZa4yj8/HHH1u9Sj9y5Iir24uiMHheb2t7MemOKABYPjXW9Jce87VXf//9t/r9999j/bZRQ65uDMi//PKL9Kb4ns3sbB988IHr24vlZ1iGZmubHVavIvKTm6TjW+DgS7e9F5E6EFezuBJDadWkTp8+rdq2bas++ugj22/rusaNG5uJUmRHxYoVrQTHGTNmxGR7kSjG5p0Fll2lONdQOr4Fjv7SHWXdT83x48dV8+bNkw1aSCzy/vvvm99jTXKo7GboZ36CZ6mdO3eW3oy4YevW+z333BOzbUY1QZtBnWVXKY7VlY5vgaO/9Gq29l4omKPU3rhx49TAgQPNjHDU2EWpzXLlyqmsWbOquXPn2nrLmMJne/BBFqezCasGog2KrVq1iuk2I4+8zaDOPkWxhsmpmHuCx58uqiwd3wJHf+llbOy5r7/+2gxOd9xxR7Kfb968WWXJksX8DsVMVq9ebePtYu7MmTPmM7A8pl2hNLrRNIkCOegHNoM6yrgSxcrVV19t+h0usEqXLm2OIZwY9+vXT02YMEE9//zzauXKlWrnzp3RzBkqLh3fAkd/6XltdJD58+ebDoL83SkhP3auXLnU7t27bbyVCCw1wudDHWGyq0+fPlEFQzzWkXD//fdbDeosu0qxMmbMGFMSFUWOLrjgggz7JuZERUo6tgWWjQ4yc+ZMs+NTC9oPPfSQypQp0zkT5PwECUHw+dauXSu9KXFn165dUQXCvHmtnJM60rVrV6tBnUsiKdbee+890/fwWBQFj5YuXWrGc6zqCZVC3rp1a6Qve1w6rgWW/vIPRtspFixYYHb8l19+ec7vZs+ebX7n59SXSAXqsGNTGHCl4DQIYjmZJExssxnUWXaVYglzmtIanydNmmR+h/EvQl9Lx7XA0l/+F9F2itCSHjx3SQl5z/G7pNXJXJ6MYR0mkOAz4GqS7Bs1apTjAJgvXz7pzTdL0GwFdJZdpVh6+OGHVebMmdWff/55zu9QWTJ79uxOXvZj6bgWWPrLXxVln1Dbt283g9H06dPNVTqWpeGZ4OOPP646duxofoe0l5deeql5ZoOZ734SCuiY/Ef2rV+/3nEAPP/886U330CyGFtBnWVXKRYQxDt06GBSWqcGOUOwOsmB16TjWmDpL//laDoFhG5JZ9RQehTJWbC0zU/Z4o4ePWq2H7P2yR14Fu4k+DkccFxhs5Y6y66Sm/DMvFq1aqavYY5TarPZy5YtaxJqOTBTOq4Flv7yrazFQpBu3bq16tu3r5lFOWvWLDPJZ8OGDWr//v3q7NmzNt5GBGp6o+NzUpx76tWr5yjwXXHFFdKbngirIWzWfmfZVbINS9FuvPFG07+wZG3QoEHm/yN3SFJY0YOf4zm6A2Ok41pg6S//IRsdJZ6Flq1hRii5o1u3bo6CHpLTeAlWRFStWtVaUEfZ1Z9++kn6Y1Gc6NWrl0n4hWfnSMX9119/qerVq5u+1qZNGxPA+/fvr7Jly2Yejzpch95fOq4Flv7yu1nuM3EHjwfQ4ZFwgdyB+RZOAh6uMLzmxx9/NI8CbAX1GjVqsCgQWYEVSYcOHUr2M9TfqF+/frI+V758+WgeMbaTjmuBpb/8f0fbSeIdzmLRyceOHSu9KXHr9ddfdxTs8GjHi5BeM5ykHeE2ZPPCFRWRWzDpF49J16xZE23ekCul41pg6S//Ikv9Ia7hiovFNNyDMqhOAt1nn30mvelp+uqrr0zKY1tB/YYbbpD+SEThYNpXKfrLl83M4RNIYXvddddJb0bcwu09J0HO6/C58MzSVlBn2VXyOumYFnh6HxzKcC8F3NChQz2RxCReffPNNxEHN2SY8wOUikWCDltBnXeKyMO2S8ezwNM7Yb10L/A6TIjDYLpjxw7pTYlLBw4ciDiwDR8+XHqzw4YCF7YCOhqKwxB50FvS8Szw9E5YJN0LvC50Bfnss89Kb0pcwolSpEENz939ZPHixVaDOsuukgdNkY5ngad3wkTpXuAHWBOMdIhkH/KXRxLMihQpIr3JjuCE0GZQ5wkmecwg6XgWeHon3C3dC/wACRf4HN0doTKO4TbsC7/ClbXNoI4rfyKPaCkdzwJP74R60r3AD5YtW2YG0A8//FB6U+JOpLejvbxcLRz33Xef1aCOZ/REHnCpdDwLPL0TYlb+DAUnVqxY4ct0lqdOnTLlLTt16iS9KXEHuaTDDV61a9eW3lwrbNZSxyx6zKYnEpZbOp7R/5mg/oObexn50Fu0aJE4ACEwvvxy1IXeYi40CKPCHNnTvn37sIPXSy+9JL251tispY717qwISIL2Sccx+ofeGe/b3LPHjx83S72QO/jXX39Vo0aNMoMOyvFhTTcq/SCoI0Wmn2zatMl8jtGjR0tvSlwJlXLMqF144YXSm2qdzVrqyEzHsqsk5A3pOEb/0DvjaVt7Fbf+kmbHKlGihKpUqZK5Qg/BMrAcOXKYZ4l+g5Kd+fPnVydPnpTelLgRbsCaMWOG9Ka6wmYtdZZdpWig3PWRI0ec/FOWTfUKvTN62eoQNWvWNMH6scceM5OdQuX5UtbWbdWqlakk5Tdz5841n2fkyJHSmxIXVq9eHXagile2a6mz7CpFAkEc4zOKAKH/HDx40MnL3C4dx+gfemc0tNExUBEqU6ZMatiwYYk/Q3m+zJkzn5Pdavr06eZvT5w4YeOtYwoDZu7cuc8pRUiR++9//xtWkHrhhRekN9VVtmups+wqAVaEoFBQSsjOiCWUoSAeOmnGI1GHqkjHMfqH3hlWFlij1GiWLFnOuTV67bXXqiZNmiT72ZYtW0wnevfdd228dUyhzCC2vXPnztKb4ntlypTJMDg1aNBAejNjwnYtdZZdpauvvtr0hcKFC6tmzZqZx5z16tVLFsRxUr127Vr1999/O34f6RhGKeh9YmU2DQbopFfogNvTmLCTFII/nrVjwpwfhZ57rl/PVPhOhU7q0mt4fIM5F0Fhu5Y6y64GG+5sde3aVVWpUiWxT+Cia8CAAVEH8SQ+k45flILeKQtt7Fk8G09ZajRUnCLprZ8///zTVMy68cYbbbxtzIVKfmLCH6+CnOnXr1+GASmelqmFy3Yt9ZYtW0p/JPKAo0ePqr59+5o+gYBu0bPS8YtS0DtlkI09i8lwuPLGFXgIlrGhEyFlJ275NGrUSOXKlcv8DDPGLZ0lxhwmkuAz3HXXXdKb4jsYXHD1nV4g6tOnj/RmirFdS52Phyjk3nvvNX2iV69etsbeAdLxi1JQlibG4TZO6Mpq6tSp6s4771QVKlRINrhgMhzWHv/nP/8xs8bPnj1r461FYG4APtNzzz0nvSm+EspNkFbDI42gs11L3c858MmuESNGmD7RrVs3G0H9Sun4RSnonZLDQj9RZ86cUdmyZUs2kBQoUEDddNNNZhBHIY54mn2L2cmlSpUyn3P58uXSm+MLSDaU3i3lihUrmrs6ZL+WOtLsEkEo5TLu3iS9oxop6dhFadD7ZoeNjoKrckzEmDVrltq+fbtvb6mHC/W8cdKCxwgbN26U3hzP69mzZ5oBB7NusdSR/sd2LfVp06ZJfyTyiFD1vw4dOph5TQ6slo5blAa9c5633F8CA7PdcXsUJVa3bt0qvTmetWrVqjQDTdmyZZnlLA22a6mz7CqF4AQPM98d3jkdKx23KA165/S23FcCJbQ+vWDBggzqqcDjieLFi6caYDCngol60me7ljrLrlLIypUrnf7Tm6XjFqVB75w8B9k4AAARhklEQVRLLPaRQMIgidnbefPmVR988IH05ngKEgylFliuueaauJpX4SZkXLQV0Fl2lSzIIx23KB16BzEJdJQwSCI1LJ9X/k/r1q1TDSodO3aU3jTfsVlLnWVXKQpfSMcryoDeSa9I95J4gCxoeCaMQbNNmzbmdnNQYb1rasGEZWids1lLHSsOUsv3TZSBadLxijKgd1I/6V4SL7A8C0lnMGji2fGyZcukNynmOnXqlOrkNz6/jZ7NWupIN4u0s0QR6CAdrygDeidVl+4l8Qbr04sVK2YGzvbt26uff/5ZepNch/zrmOiWMnCw7KxdNmupozAMCsQQhamIdLyiMOgdxRlKlqE+dehqHZWP4jmz3Pz5801K36TBAicyvAK0z3YtdZRwDfLjIQrbNuk4RWHSO+s16d4Sr9atW6eqV69uBk8Usdm9e7f0JlmDgN24ceNkAeLSSy/lTGqX2a6ljhMEnCgQpeNx6ThFYdI7i0mfXTZnzpzENdmofOT3W52hNJKhduGFF6p58+ZJb1Zg2K6lzlz6lIEbpeMUhUnvrIrSvSUokB4XV1dYEzx48GDfZUpD0EbwDgWCyy+/XE2fPl16swLJdi11TLojSo10jKII6X0WP/eCfQBZ5v7973+bgfTmm29Wr7zi3dWDJ0+eVE899ZQqUaKE2d6iRYuayW6YCEeybNdSZ9lVSsV70vGJIqR32pPSvSaItm3bZgZRDKYo+ILyhqtXr5beLGPDhg2m6E6ojvkVV1yhZs+erU6fPi29aZSE7VrqLLtKKQyWjk8UIb3TbpTuNUGGWfEPP/ywqlKlSuIz6YEDB5pJdbG0d+9eNWbMGFW5cuXEk4w+ffqoL7/8MqbbQZGxXUudSYAoierS8YkckO41lADP1bHMDdnBihQpYvLEt2jRwtz2diOwIsvd2LFjE5dDITC0bdtWvf3229bfi9yDREa2Ajoa+hsF3mHpuEQO6Z33pnTvoXMh4KLyVtOmTU1wR974K6+80tShx9X0kiVLzBUa/m7Pnj1mBjSy1qV04sQJc8WPdeMjRoxQN9xwQ+KtWrzeoEGD1GuvvZbqvyV/sF1LferUqdIfiWTNlY5L5JDeeT2kew9l7NNPP1ULFixQjz32mLktj6vpRo0aqVq1aqkKFSqYLHU5c+Y0AzLqtZcsWdLMrK9fv7669dZbVe/evdX48ePVCy+8oNauXSv9ccgy27XUGdQDral0XCKH9M4rKd17iCh6tmupM6gH0inpmERR0jvxU+leRETRw9JCBnWKwnzpeERR0jtxoHQvIiI7MC+CQZ0cai4djyhKeieWku5FRGQPchswqFOEeLs9XuiduUa6NxGRPUgQZDOoT5kyRfojkbsWSMchskTvzD7SvYmI7AplJLTVcDuf4lZL6ThEluidWVy6NxGRfbZvv6OgC0uvxp1TuuWQjkNkkd6hK6V7FRHZh1S+NoN69erV1YEDB6Q/FtmzSDr+kGV6p3aT7lVE5A7bs9+RzAiZCikuNJGOP2SZ3qn5dWNZLaI4hQIsNoM6shO+/vrr0h+LonNQOvaQS/TOfV66dxGRe2bOnGk1qKNNmDBB+mORc2Ok4w65RO/cRtK9i4jchatq20G9ffv2nCznT6Wl4w65SO/gb6R7GBG5a82aNYmV92y18uXLq23btkl/NArfSul4Qy7TO/kB6V5GRO7buXOnqlSpkvWrdSah8Y120vGGXKZ38gXSvYyIYuPXX39Vt912m/Wg3qRJE3X8+HHpj0dpOy4dayhG9M5eJt3biCh2Jk2aZD2olyxZUm3cuFH6o1HqJkvHGYoRvbNbSvc2Ioqtjz76SBUuXNh6YB87dqz0R6NzVZOOMxRDeofvl+5xRBRbP/zwg6pXr571oN6oUSO1Y8cO6Y9HCVZLxxeKMb3TB0v3OiKSMWDAAOtBHa1///58ti6vhXR8oRjTOz2PblxYShRQixYtUvny5bMe1AsUKKCmTZsm/fGC6oB0bCEheudPlu59RCTn0KFDqlmzZq5crVetWlWtW7dO+iMGzQDpuEJC9M4vJ937iEgertaLFCniSmBv166dOnjwoPRHDAKUSc0jHVdIkO4Ar0n3QiKS99NPP5ng60ZQz5Ejhxo6dKg6duyY9MeMZ5Ok4wkJ053gauleSETe8fbbb6sLLrjAlcCOZ/ajRo1SJ06ckP6Y8aisdDwhD9AdgdkhiCjRL7/8orp27epKUA8F9oceeogz4u15VTqOkEfoznCrdG8kIu/BpDY31q2HWq5cuVTfvn3Vvn37pD+q310tHUfIQ3SHYBklIkrVm2++aWatuxXY0dq2bavef/996Y/qR+ul4wd5jO4UraV7JRF524IFC9Qll1ziamCvUKGCGjdunDpy5Ij0x/WLRtLxgzxId4yvpXsmEXnfW2+9pa6++mpXAzsaqro9+eST6ttvv5X+yF7Fq3NKne4cHaR7JxH5x/r161X79u1dD+xoqO3er18/c5eAAT5RQ+m4QR6mOwhnpxBRRHB7HLfJS5UqFZPgjoaldS1btlQTJkwwz/i/+eYb6a8h1nh1TunTnaSLdC8lIv9avXq1WfKWP3/+mAX3UEMCmzp16phAj0IxEydONFf0H374odq0aZPas2dPPD2bv0Y6XpAP6I4SuFNdIrJvyZIlqnPnzqpQoUIxD+7pNSyX8zmWSKXw6M7STrq3ElF8wfP2Bx98UF1xxRUM6NG7XDpOkI/oDrNVuscSUXw6ffq0WXOObHGNGzdWxYsXdzWA16xZU3Xo0EE98sgj6t1331VHjx6V/gqisUI6PpDP6E5zo3SvJaLgOHXqlNq1a5d53v3GG2+YCnDz5s1TM2bMUJMnTzaT35AHftiwYWrAgAFqyJAhasSIEWr8+PHm9/g7/P3LL79s8tHjjsD+/fulP5YbLpaOD+RDuuN8JN1ziYgo0UzpuEA+pTtPHeneS0RExm+6FZGOC+RjugO9It2LiYhIDZGOB+RzuhNVku7FREQB9610LKA4oTvTU9K9mYgowG6TjgMUJ3Rnyq9b3KRXIiLykXXSMYDijGJKWCIiCTWlx3+KQ7pjfSrds4mIAmSq9LhPcUp3rurSvZuIKCB+0i2/9LhPcUx3sKnSvZyIKADaSo/3FOdUwgS5Y9I9nYgojq2SHuspIHRnu0u6txMRxbGy0uM8BYjucCukezwRURy6X3p8p4DRna6Ebielez4RURzZKT22U0DpztdVuvcTEcWRK6XHdQowxVvvREQ2PCM9nlPAKd56JyKK1je65ZIez4mYFpaIKDq1pMdxokS6Qy6TPiKIiHzoXunxmygZ3SkLK1ZkIyKKxGrpsZsoVbpzXid9dBAR+cRR3YpLj9tEadId9CHpo4SIyAeaSI/XRBnSHfUj6SOFiMjDZkiP00Rh0Z21uGIBFyKi1OzQLbv0OE0UNt1hb5Y+aoiIPOY33SpLj89EEdMd9xHpo4eIyENukx6XiRzTHXi19BFEROQBT0qPx0RR0Z04l27fSx9JRESCPpMei4ms0J25ovTRREQk5GfdLpAeh4ms0R26mfRRRUQkoIH0+Etkne7YE6SPLCKiGLpfetwlco3iJDkiCoal0uMtkat0J8+k20HpI42IyEVbFOubUxDojp5Dt1PCBxwRkRt+UCy6QkGiO3wh6aOOiMgyXKhUlx5fiWJOd/xK0kcfEZFFt0iPq0RicABIH4FERBbcIz2eEonTB0JP6SORiCgKc6THUSLP0AfEZOkjkojIgQ+kx08iz9EHxivSRyYRUQQ26ZZXeuwk8hx9YJyn2wbhA5SIKBxf61ZQetwk8iyVkHhmp/CBSkSUnu90Kyo9XhJ5nj5QMut2RPiAJSJKzWHF6mlE4dMHTDbdTggfuERESR3XrZT0+EjkO/rAya3baeEDmIgIftOtrPS4SORbiiliiUgeLizKSY+HRL6nD6Sy0kczEQVaGelxkChu6AOqqvQRTUSBxNnsRLbpA6uW9JFNRIHxq2LSGCL36AOsumItdSJyF2qaZ5ce74jinj7Qqul2TPiAJ6L49JVuWaTHOaLA0AdcBd1+FD7wiSi+fKpbJunxjShw9IFXWrdvZY9/IooTr+l2nvS4RhRY+gC8QLcdwgMBEfnbFOmxjIj+LzH5zEbpEYGIfGmI9BhGREnogzKPbiukRwYi8pVW0mMXEaVBH6CzpUcIIvKFWtLjFRFlQB+o90mPFETkaSx/SuQX+oBtLT1iEJHnIH9FbunxiYgipA/ca1RC/WIiop26/Ut6XCIih/QBXEm3fcIDCRHJellxjTmR/+kDuYhuG4QHFCKS0U96DCIii/RBnV0lnKUTUTD8rNtl0mMPEblEH+C9pUcZInLd57oVlB5viMhlKqGuOnPAE8Wn6dJjDBHFkD7o8+m2RHrkISKr7pAeW4hIiB4A+kmPQEQUtc26VZIeT4hImB4ILle8BU/kV49LjyFE5CEq4Rb829IjExGF7ZBuN0iPHUTkUXqA6K7bSeGBiojS945uhaXHCyLyOD1QlNRtjfCARUSp+6/0GEFEPqMHjj66/SY9ehGRsVG36tLjAhH5lB5AKui2TnggIwoynFQPkh4LiChO6AFloG6nhQc2oqB5X7fS0sc/EcUZlVC5baPwAEcUBEd16yJ9zBNRnNMDTV/FOutEblmoW1Hp45yIAkIllGR9TnjgI4onSO7UWPrYJqKA0gPQVbp9KTwQEvnZKd0elD6WiYgMPSD11+2E8MBI5Dev6Xah9PFLRJSMHpiK6/a88ABJ5Ad7dLtG+pglIkqXHqgaKM6GJ0rNr7oNkz5GiYgiogeuJrp9JjyAEnnFFMXZ60TkZ3oQu1Ul1GsmCiKsBiklfRwSEVmjB7WWun0hPLgSxcorulWSPu6IiFyjB7k2um0XHmyJ3LJct1rSxxkRUczoQa+t4hU7xQ8E8nrSxxURkRg9CN6s24fCgzGRU2/oVkf6OCIi8gw9KNbV7U3hwZkoXIt0u1j6uCEi8iwMkrq9IDxYE6Vlnm4VpI8TIiLf0INmGd2mKtZhJ3moLjhRtzLSxwURkW/pQTSvbn0Ui8BQ7CExUlfdsksfB0REcUUlpJVdIDvGUwCgJsGV0v2diCju6cG2qG73qYQa0kQ2oGDKMN2KSPdvIqJA0gNwM92WycYC8qkfdXtK8WqciMg79KBcWCU8a/9ENESQ1/2iEmaq3yTdZ4mIKAN6sC6r2wO67RANHeQlS3RrpTjBjYjIn/QAXku3R3X7XjScUKzhShwTKG/XLZd0PyQiIov0wH6NbuN0+1ww0JB7jug2W7cm0n2NiIhiRA/6hXRrr9tc3Q5KRiGKCgr8PK7btdJ9ioiIPEAHhEt0u0e3d3Q7JRmhKF27dJuhEsrwFpLuN0RE5HEqIYnNcN1W6PabYAALOuQaQG7/jrpdKN0viIjI53QwuUolJB7BFfxJwQAX7z7VbZJurXUrLr3fiYgozqmEcq+DdXtRt62CAdDP9quEkrnI+neN4pIyIiLyAh2QKquEtc4jdXtZcR18yCGV8OjiSd26qYS7HXmk9xcREVFEVMJaeAT6gbpNVglJTjbrdkwmvlp3VLctui3VbZpKeDRxp25X61ZA+vsnIiJynQ54OXSrptstuvXWbYxKmMWNK/z3VULgx63pWE/MO6ESZpR/rNvrus3U7SHd+uvWTrdrVcIdCd4mJyIiipQOoBeohBMAzMK/QSWcCNz2T5DtpBJuaePE4L+63asSZuqPTKXhb+7Qrek/r1VTt3KKS8GIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiEjM/wPMGM7/E4qArQAAAABJRU5ErkJggg==";
}

function studioReceiptHtml_(data, logo, date) {
  function esc(value) {
    return String(value || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  const money = "INR " + (data.amount / 100).toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ",");
  const sessions = String(data.sessions || "").split(", ");
  const service = data.course ? esc(data.course) : "Bridal booking advance<br>" +
    String(data.dates || "").split(", ").map(function(day, i) {
      return esc(day.split("-").reverse().join("/")) + " &nbsp; " + esc(sessions[i]);
    }).join("<br>") + (data.venue ? "<br>Venue &middot; " + esc(data.venue) : "");
  const terms = data.course
    ? "This receipt records your course advance. We will confirm any remaining balance separately."
    : "The booking advance is non-refundable. Please share this receipt in your booking WhatsApp chat. Your booking is confirmed once the studio verifies your details and confirms the dates.";
  return '<!doctype html><html><head><meta charset="utf-8"><style>' +
    '@page{size:A4;margin:13mm 18mm 18mm}body{padding-top:5mm;font:14px/1.55 Arial,sans-serif;color:#402a23;margin:0 auto;max-width:680px;overflow-wrap:anywhere}' +
    'table{width:100%;border-collapse:collapse;table-layout:fixed}td{vertical-align:top;padding:9px 0}h1,h2{font:30px Georgia,serif;margin:0 0 6px}h2{font-size:23px}' +
    'small{display:block;font:bold 11px Arial;letter-spacing:1.5px;color:#865b39;margin-bottom:6px;text-transform:uppercase}' +
    '.right{text-align:right}.line{border-bottom:1px solid #dac7b6;padding-bottom:20px;margin-bottom:22px}.total{background:#432a22;color:white;padding:18px;margin:18px 0}.foot{font-size:12px;color:#664837}p{margin:18px 0}</style></head><body>' +
    '<div class="line"><img style="float:right;width:102px;margin-top:-16px" src="' + logo + '" alt="SK Bridal Studio"><h1>SK Bridal Studio</h1><small>Beauty &middot; Elegance &middot; Grace</small></div>' +
    '<h2>Payment receipt</h2>SK-' + esc(data.id) + '<table><tr><td><small>Received from</small><b>' + esc(data.name) + '</b><br>' + esc(data.email) +
    '</td><td class="right"><small>Payment date</small>' + esc(date) + '</td></tr></table>' +
    '<p><small>Service</small>' + service + '</p><div class="total"><b style="float:right;font-size:18px">' + money + '</b>Advance paid</div>' +
    '<div class="line"><small>Paid via Razorpay ' + esc(data.method).toUpperCase() + '</small>Payment ID &nbsp; ' + esc(data.id) + '<br>Order ID &nbsp; ' + esc(data.order) + '</div>' +
    '<p><small>Terms and conditions</small>' + terms + '</p><div class="foot">Thank you for choosing SK Bridal Studio.<br>+91 86680 38093 &nbsp; &middot; &nbsp; skbridalstudioteam@gmail.com</div></body></html>';
}

// Claim one row at a time. Never automatically resend an ambiguous delivery.
function sendStudioReceipts() {
  const sheet = studioReceiptSheet_();
  if (sheet.getLastRow() < 2) return;
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
  let logo, count = 0;
  for (let i = 0; i < rows.length && count < 10; i++) {
    if (rows[i][1] !== "Pending") continue;
    if (!MailApp.getRemainingDailyQuota()) return;
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(5000)) return;
    const range = sheet.getRange(i + 2, 1, 1, 5);
    let row;
    try {
      row = range.getValues()[0];
      if (row[0] !== rows[i][0] || row[1] !== "Pending") continue;
      row[1] = "Processing";
      row[2] = new Date();
      row[4] = Number(row[4]) + 1;
      range.setValues([row]);
      SpreadsheetApp.flush();
    } finally { lock.releaseLock(); }
    count++;
    let status = "Review";
    try {
      const data = JSON.parse(row[3]);
      if (data.id !== row[0] || !/^pay_[A-Za-z0-9]+$/.test(data.id) ||
          !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(data.email)) throw new Error("Review recipient");
      status = row[4] < 3 ? "Pending" : "Review";
      logo = logo || studioReceiptLogo_();
      const date = Utilities.formatDate(new Date(data.timestamp), "Asia/Kolkata", "dd MMM yyyy, hh:mm a 'IST'");
      const html = studioReceiptHtml_(data, logo, date);
      const pdf = Utilities.newBlob(html, "text/html", "receipt.html").getAs("application/pdf").setName("SK-" + data.id + ".pdf");
      status = "Review";
      MailApp.sendEmail({
        to: data.email, name: "SK Bridal Studio", replyTo: "skbridalstudioteam@gmail.com",
        subject: "SK Bridal Studio | Payment receipt SK-" + data.id,
        body: "Thank you for choosing SK Bridal Studio.\n\nWe received your advance of INR " + (data.amount / 100).toFixed(2) +
          " for " + (data.course || "your bridal booking") + ". Your PDF receipt is attached.\n\n" +
          (data.course ? "We will confirm any remaining balance separately." : "Please share the receipt in your booking WhatsApp chat for confirmation.") +
          "\n\nSK Bridal Studio\n+91 86680 38093", attachments: [pdf]
      });
      status = "Sent";
    } catch (_) { console.error("Receipt processing failed for " + row[0]); }
    if (range.getValues()[0][0] !== row[0]) throw new Error("Receipt row moved during delivery");
    sheet.getRange(i + 2, 2, 1, 2).setValues([[status, new Date()]]);
  }
}
