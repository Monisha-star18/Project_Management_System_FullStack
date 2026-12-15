import { byId, element, confirmAction, showError } from "./ui_helpers.js";

function addField(container, definition) {
  const wrapper = element("div", definition.fullWidth ? "form-field form-field--full" : "form-field");
  const id = `form-${definition.name}`;
  const label = element("label", "form-label", definition.label);
  label.htmlFor = id;
  const field = definition.type === "select" ? document.createElement("select") :
    definition.type === "textarea" ? document.createElement("textarea") : document.createElement("input");
  field.className = definition.type === "select" ? "form-select" : "form-control";
  field.id = id;
  field.name = definition.name;
  if (definition.type !== "select" && definition.type !== "textarea") field.type = definition.type || "text";
  if (definition.type === "textarea") field.rows = 3;
  if (definition.required) field.required = true;
  if (definition.minLength) field.minLength = definition.minLength;
  if (definition.maxLength) field.maxLength = definition.maxLength;
  if (definition.min !== undefined) field.min = definition.min;
  if (definition.max !== undefined) field.max = definition.max;
  if (definition.placeholder) field.placeholder = definition.placeholder;
  if (definition.options) {
    definition.options.forEach((option) => {
      const optionNode = element("option", "", option.label);
      optionNode.value = String(option.value);
      field.append(optionNode);
    });
  }
  if (definition.value !== undefined && definition.value !== null) field.value = String(definition.value);
  if (definition.help) {
    wrapper.append(label, field, element("div", "form-text", definition.help));
  } else {
    wrapper.append(label, field);
  }
  container.append(wrapper);
  return field;
}

export function openForm(title, eyebrow, fields, submitLabel, onSubmit, context) {
  byId("formModalTitle").textContent = title;
  byId("formModalEyebrow").textContent = eyebrow;
  byId("formSubmitButton").textContent = submitLabel;
  const container = byId("formModalFields");
  container.replaceChildren();
  fields.forEach((field) => addField(container, field));
  context.state.submitForm = onSubmit;
  const form = byId("actionForm");
  form.dataset.fields = JSON.stringify(fields.map((field) => field.name));
  setupFormValidation(form, fields);
  context.modal().show();
}

function isoDate(date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function updateDateMinimums(form, fields) {
  fields.filter((field) => field.minFrom).forEach((field) => {
    const input = form.elements.namedItem(field.name);
    const minimumInput = form.elements.namedItem(field.minFrom);
    input.min = minimumInput.value;
  });
}

function clearDateOrderError(input) {
  input.parentElement.querySelector(".form-date-order-error")?.remove();
  if (!input.parentElement.querySelector(".field-error")) {
    input.classList.remove("is-invalid");
  }
}

function validateDateOrder(form, fields) {
  const changedField = form.dataset.dateOrderChanged;
  let valid = true;
  fields.forEach((field) => {
    const input = form.elements.namedItem(field.name);
    clearDateOrderError(input);
    if (field.name !== changedField) return;

    const otherInput = form.elements.namedItem(field.dateOrder.otherField);
    if (!input.value || !otherInput.value) return;
    const isValid = field.dateOrder.direction === "before-or-equal"
      ? input.value <= otherInput.value
      : input.value >= otherInput.value;
    if (isValid) return;

    const error = element("small", "field-error form-date-order-error", field.dateOrder.message);
    input.insertAdjacentElement("afterend", error);
    input.classList.add("is-invalid");
    valid = false;
  });
  return valid;
}

export { isoDate };

export function setupFormValidation(form, fields) {
  const dateOrderFields = fields.filter((field) => field.dateOrder);
  if (dateOrderFields.length) {
    const defaultChangedField = dateOrderFields[dateOrderFields.length - 1];
    form.dataset.dateOrderChanged = defaultChangedField.name;
    form.dataset.dateOrderFields = JSON.stringify(dateOrderFields);
    updateDateMinimums(form, fields);
    dateOrderFields.forEach((field) => {
      const input = form.elements.namedItem(field.name);
      const handleDateChange = () => {
        form.dataset.dateOrderChanged = field.name;
        updateDateMinimums(form, fields);
        validateDateOrder(form, dateOrderFields);
      };
      input.addEventListener("input", handleDateChange);
      input.addEventListener("change", handleDateChange);
    });
  } else {
    delete form.dataset.dateOrderChanged;
    delete form.dataset.dateOrderFields;
  }

  const $ = window.jQuery;
  if (!$?.validator) {
    form.noValidate = false;
    return;
  }

  if (!$.validator.methods.phoneDigits) {
    $.validator.addMethod("phoneDigits", function (value, element) {
      return this.optional(element) || /^\d{10}$/.test(value);
    }, "Enter a 10-digit phone number.");
  }
  if (!$.validator.methods.passwordCharacters) {
    $.validator.addMethod("passwordCharacters", function (value, element) {
      return this.optional(element) || /^[A-Za-z0-9@$!%*?&]+$/.test(value);
    }, "Use only letters, numbers, or @$!%*?&.");
  }
  if (!$.validator.methods.pastDate) {
    $.validator.addMethod("pastDate", function (value, element) {
      return this.optional(element) || (/^\d{4}-\d{2}-\d{2}$/.test(value) && value < isoDate(new Date()));
    }, "Joining date must be before today.");
  }
  if (!$.validator.methods.dateMinimum) {
    $.validator.addMethod("dateMinimum", function (value, element) {
      return this.optional(element) || !element.min || value >= element.min;
    }, "Choose a date on or after the minimum date.");
  }

  $(form).off(".validate").removeData("validator").removeData("unobtrusiveValidation");
  form.noValidate = true;
  const rules = {};
  const messages = {};

  fields.forEach((field) => {
    const fieldRules = {};
    const fieldMessages = {};
    if (field.required) {
      fieldRules.required = true;
      fieldMessages.required = `${field.label} is required.`;
    }
    if (field.type === "email") {
      fieldRules.email = true;
      fieldMessages.email = "Enter a valid email address.";
    }
    if (field.type === "date") {
      fieldRules.dateISO = true;
      fieldMessages.dateISO = "Enter a valid date.";
      if (field.name === "start_date" || field.name === "due_date") {
        fieldRules.dateMinimum = true;
        fieldMessages.dateMinimum = field.name === "start_date"
          ? "Start date must be today or later."
          : "Due date must be on or after the start date.";
      }
    }
    if (field.type === "number") {
      fieldRules.number = true;
      fieldMessages.number = "Enter a valid number.";
    }
    if (field.minLength) {
      fieldRules.minlength = field.minLength;
      fieldMessages.minlength = `Enter at least ${field.minLength} characters.`;
    }
    if (field.maxLength) {
      fieldRules.maxlength = field.maxLength;
      fieldMessages.maxlength = `Enter no more than ${field.maxLength} characters.`;
    }
    if (field.min !== undefined && field.type === "number") {
      fieldRules.min = field.min;
      fieldMessages.min = field.minMessage || `Enter a value of at least ${field.min}.`;
    }
    if (field.max !== undefined && field.type === "number") {
      fieldRules.max = field.max;
      fieldMessages.max = field.maxMessage || `Enter a value no greater than ${field.max}.`;
    }
    if (field.name === "phone") fieldRules.phoneDigits = true;
    if (field.name === "password") fieldRules.passwordCharacters = true;
    if (field.name === "joining_date") {
      fieldRules.pastDate = true;
      fieldMessages.pastDate = "Joining date must be before today.";
    }
    if (Object.keys(fieldRules).length) {
      rules[field.name] = fieldRules;
      messages[field.name] = fieldMessages;
    }
  });

  $(form).validate({
    errorElement: "small",
    errorClass: "field-error",
    rules,
    messages,
    errorPlacement(error, input) {
      error.insertAfter(input);
    },
    highlight(input) {
      input.classList.add("is-invalid");
    },
    unhighlight(input) {
      input.classList.remove("is-invalid");
    }
  });
}

export function readFormValues(form) {
  const values = {};
  JSON.parse(form.dataset.fields || "[]").forEach((name) => {
    const field = form.elements.namedItem(name);
    values[name] = field.value;
  });
  return values;
}

export async function runFormSubmit(event, context) {
  event.preventDefault();
  const form = event.currentTarget;
  const dateOrderFields = JSON.parse(form.dataset.dateOrderFields || "[]");
  if (dateOrderFields.length && !validateDateOrder(form, dateOrderFields)) return;
  const isValid = window.jQuery?.validator
    ? window.jQuery(form).valid()
    : form.reportValidity();
  if (!isValid || typeof context.state.submitForm !== "function") return;
  const submitButton = byId("formSubmitButton");
  const confirmed = await confirmAction(
    "Confirm this change?",
    `Continue with "${submitButton.textContent.trim()}"?`,
    submitButton.textContent.trim()
  );
  if (!confirmed) return;

  submitButton.disabled = true;
  try {
    await context.state.submitForm(readFormValues(form));
    context.modal().hide();
  } catch (error) {
    await showError(error, "Unable to save changes");
  } finally {
    submitButton.disabled = false;
  }
}
