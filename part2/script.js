/*
  COMP 4610 GUI I - HW4 Part 2: jQuery UI Sliders + Tabs
  Author:  Khaled Abdelrahman
  Email:   khaled_abdelrahman@student.uml.edu

  This file keeps EVERYTHING from Part 1 (the jQuery Validation plugin, custom
  rules, and messages) and adds the Part 2 features on top:

    A. Two-way binding between each slider and its text box (sliders are jQuery
       UI widgets). Dragging a slider fills its box; typing a valid number in a
       box moves its slider. See setUpSliders().

    B. A live preview table that re-draws on every change (slider OR keystroke),
       but only when all four values are currently valid. See updatePreview().

    C. A jQuery UI tabbed interface. The "Generate Table" button (guarded by the
       validation plugin) snapshots the current values into a brand-new tab,
       labelled with the four parameters. See generateTab().

    D. Tab deletion: each tab has an x, and the "Manage Tables" list offers a
       per-table Delete button plus "Delete Selected" and "Delete All" for bulk
       removal. See closeTab(), addManageEntry(), and the button handlers.

  Sources used:
    - jQuery Validation plugin:   https://jqueryvalidation.org/
    - jQuery UI Slider widget:    https://api.jqueryui.com/slider/
    - jQuery UI Tabs widget:      https://api.jqueryui.com/tabs/
    - Closable-tabs pattern:      https://jqueryui.com/tabs/#manipulation
    - Dan Wellman, "jQuery UI" (Ch. 3 Tabs, Ch. 6 Slider)
    - MDN Web Docs (document.createElement)
*/

// Allowed range for every value (also used as the slider min/max).
var MIN_ALLOWED = -50;
var MAX_ALLOWED = 50;

// Gives each generated tab a unique id (tab-table-1, tab-table-2, ...).
var tabCounter = 0;

// The four fields, each paired with the slider that controls it. partner is the
// other half of a min/max pair, used so changing one re-checks the other.
var FIELDS = [
  { input: "#minCol", slider: "#sliderMinCol", partner: "#maxCol" },
  { input: "#maxCol", slider: "#sliderMaxCol", partner: "#minCol" },
  { input: "#minRow", slider: "#sliderMinRow", partner: "#maxRow" },
  { input: "#maxRow", slider: "#sliderMaxRow", partner: "#minRow" }
];


$(document).ready(function () {
  setUpValidation();   // (Part 1) plugin rules, messages, placement
  setUpSliders();      // (A) sliders + two-way binding
  setUpTabs();         // (C) the tabs widget
  setUpManageButtons();// (D) bulk-delete buttons + per-tab close clicks
  updatePreview();     // draw the first preview from the default values
});


/* =========================================================================
   PART 1 CARRIED OVER: the jQuery Validation plugin
   ========================================================================= */
function setUpValidation() {

  // Custom rule: value must be a whole number (the built-in "number" allows
  // decimals, which do not belong on the edge of a multiplication table).
  $.validator.addMethod("integer", function (value, element) {
    return this.optional(element) || /^-?\d+$/.test(value);
  }, "Please enter a whole number (no decimals).");

  // Custom rule for the two "maximum" boxes: must be >= the matching minimum.
  // If either box is not yet a number, return true so other rules speak first.
  $.validator.addMethod("notLess", function (value, element, minSelector) {
    var minVal = parseInt($(minSelector).val(), 10);
    var maxVal = parseInt(value, 10);
    if (isNaN(minVal) || isNaN(maxVal)) {
      return true;
    }
    return maxVal >= minVal;
  }, "This maximum must be greater than or equal to its matching minimum.");

  $("#rangeForm").validate({
    rules: {
      minCol: { required: true, integer: true, range: [MIN_ALLOWED, MAX_ALLOWED] },
      maxCol: { required: true, integer: true, range: [MIN_ALLOWED, MAX_ALLOWED], notLess: "#minCol" },
      minRow: { required: true, integer: true, range: [MIN_ALLOWED, MAX_ALLOWED] },
      maxRow: { required: true, integer: true, range: [MIN_ALLOWED, MAX_ALLOWED], notLess: "#minRow" }
    },
    messages: {
      minCol: {
        required: "Please enter a Minimum Column Value.",
        integer:  "Minimum Column Value must be a whole number (e.g. -3, 0, 7).",
        range:    "Minimum Column Value must be between " + MIN_ALLOWED + " and " + MAX_ALLOWED + "."
      },
      maxCol: {
        required: "Please enter a Maximum Column Value.",
        integer:  "Maximum Column Value must be a whole number (e.g. -3, 0, 7).",
        range:    "Maximum Column Value must be between " + MIN_ALLOWED + " and " + MAX_ALLOWED + ".",
        notLess:  "Maximum Column Value must be greater than or equal to the Minimum Column Value."
      },
      minRow: {
        required: "Please enter a Minimum Row Value.",
        integer:  "Minimum Row Value must be a whole number (e.g. -3, 0, 7).",
        range:    "Minimum Row Value must be between " + MIN_ALLOWED + " and " + MAX_ALLOWED + "."
      },
      maxRow: {
        required: "Please enter a Maximum Row Value.",
        integer:  "Maximum Row Value must be a whole number (e.g. -3, 0, 7).",
        range:    "Maximum Row Value must be between " + MIN_ALLOWED + " and " + MAX_ALLOWED + ".",
        notLess:  "Maximum Row Value must be greater than or equal to the Minimum Row Value."
      }
    },

    // Each message goes inside its own field's .field box, under the input.
    errorElement: "div",
    errorPlacement: function (error, element) {
      error.addClass("field-error");
      error.appendTo(element.closest(".field"));
    },
    highlight:   function (element) { $(element).addClass("input-invalid"); },
    unhighlight: function (element) { $(element).removeClass("input-invalid"); },

    // Only fires when every field is valid: snapshot the values into a new tab.
    // Returns false so the form never submits / the page never reloads.
    submitHandler: function () {
      generateTab();
      return false;
    }
  });
}


/* =========================================================================
   (A) jQuery UI SLIDERS with two-way binding
   ========================================================================= */
function setUpSliders() {
  FIELDS.forEach(function (f) {

    // Start each slider at its box's current value (clamped into range).
    var start = clamp(parseInt($(f.input).val(), 10));

    $(f.slider).slider({
      min: MIN_ALLOWED,
      max: MAX_ALLOWED,
      value: start,

      // SLIDER -> BOX. Dragging (or arrow-keying) the slider fires "slide",
      // which fills the text box, keeps validation in sync, and re-draws the
      // preview. We only attach "slide" (a user action), not "change", so that
      // our own programmatic slider("value", n) calls below do NOT loop back.
      slide: function (event, ui) {
        $(f.input).val(ui.value);
        syncValidation(f);
        updatePreview();
      }
    });

    // BOX -> SLIDER. Typing in the box moves the slider, but only when what was
    // typed is a whole number inside the allowed range (otherwise we leave the
    // slider where it is and let the validation plugin flag the box).
    $(f.input).on("input keyup change", function () {
      var raw = $.trim($(this).val());
      if (/^-?\d+$/.test(raw)) {
        var n = parseInt(raw, 10);
        if (n >= MIN_ALLOWED && n <= MAX_ALLOWED) {
          $(f.slider).slider("value", n);
        }
      }
      syncValidation(f);
      updatePreview();
    });
  });
}

/*
  Re-validate a field and its min/max partner so error messages appear/clear
  the instant either side of a pair changes.
*/
function syncValidation(f) {
  $(f.input).valid();
  if ($.trim($(f.partner).val()) !== "") {
    $(f.partner).valid();
  }
}

/* Keep a number inside the allowed slider range. */
function clamp(n) {
  if (isNaN(n)) { n = 0; }
  return Math.max(MIN_ALLOWED, Math.min(MAX_ALLOWED, n));
}


/* =========================================================================
   (B) LIVE PREVIEW
   ========================================================================= */
/*
  Reads the four boxes WITHOUT showing any error messages. Returns an object of
  numbers if everything is valid (whole numbers, in range, min <= max), or null
  if anything is off. Used only to decide whether a preview can be drawn.
*/
function readValuesQuietly() {
  var vals = {
    minCol: intInRange($("#minCol").val()),
    maxCol: intInRange($("#maxCol").val()),
    minRow: intInRange($("#minRow").val()),
    maxRow: intInRange($("#maxRow").val())
  };
  if (vals.minCol === null || vals.maxCol === null ||
      vals.minRow === null || vals.maxRow === null) {
    return null;
  }
  if (vals.minCol > vals.maxCol || vals.minRow > vals.maxRow) {
    return null;
  }
  return vals;
}

/* Returns a whole number in range, or null. */
function intInRange(raw) {
  var s = $.trim(raw || "");
  if (!/^-?\d+$/.test(s)) { return null; }
  var n = parseInt(s, 10);
  if (n < MIN_ALLOWED || n > MAX_ALLOWED) { return null; }
  return n;
}

/* Re-draw the preview table on the Controls tab from the current values. */
function updatePreview() {
  var vals = readValuesQuietly();
  var hint = $("#previewHint");
  var container = document.getElementById("previewContainer");

  if (!vals) {
    container.innerHTML = "";
    hint.text("Enter four valid whole numbers (each minimum \u2264 its maximum) to see a preview.");
    return;
  }

  hint.text("Columns " + vals.minCol + " \u2192 " + vals.maxCol +
            ",  Rows " + vals.minRow + " \u2192 " + vals.maxRow + ".");
  container.innerHTML = "";
  container.appendChild(buildTable(vals.minCol, vals.maxCol, vals.minRow, vals.maxRow));
}


/* =========================================================================
   (C) TABS: generate a new tab per table
   ========================================================================= */
function setUpTabs() {
  $("#tabs").tabs();

  // Clicking the little x on a tab closes that tab. We stop the click from also
  // trying to activate the (about-to-be-removed) tab.
  $("#tabs").on("click", "span.tab-close", function (event) {
    event.stopPropagation();
    var href = $(this).closest("li").find("a").attr("href"); // e.g. "#tab-table-3"
    closeTab(href.substring(1));
  });
}

/*
  Build a fresh table from the current (already-validated) values and show it in
  a new tab. Called from the validation plugin's submitHandler.
*/
function generateTab() {
  var minCol = parseInt($("#minCol").val(), 10);
  var maxCol = parseInt($("#maxCol").val(), 10);
  var minRow = parseInt($("#minRow").val(), 10);
  var maxRow = parseInt($("#maxRow").val(), 10);

  tabCounter++;
  var panelId = "tab-table-" + tabCounter;
  var label = "Cols " + minCol + "\u2013" + maxCol + " \u00d7 Rows " + minRow + "\u2013" + maxRow;

  // Navigation entry: a link to the panel plus a close (x) icon.
  var li = $(
    '<li>' +
      '<a href="#' + panelId + '">' + label + '</a>' +
      '<span class="ui-icon ui-icon-close tab-close" title="Close this table"></span>' +
    '</li>'
  );
  $("#tabs > ul").append(li);

  // Panel: a short caption plus the scrollable table.
  var panel = $('<div id="' + panelId + '"></div>');
  panel.append(
    $('<p class="tab-params"></p>').text(
      "Multiplication table for columns " + minCol + " to " + maxCol +
      " and rows " + minRow + " to " + maxRow + "."
    )
  );
  var wrap = $('<div class="table-container"></div>');
  wrap.append(buildTable(minCol, maxCol, minRow, maxRow));
  panel.append(wrap);
  $("#tabs").append(panel);

  // Tell jQuery UI about the new tab, then jump to it so the user sees it.
  $("#tabs").tabs("refresh");
  $("#tabs").tabs("option", "active", $("#tabs > ul > li").length - 1);

  // Add a matching row to the "Manage Tables" list.
  addManageEntry(panelId, label);
}


/* =========================================================================
   (D) DELETING TABS: one at a time and in bulk
   ========================================================================= */
function setUpManageButtons() {

  // Per-row Delete button in the Manage Tables list.
  $("#manageList").on("click", ".manage-del", function () {
    closeTab($(this).data("target"));
  });

  // Delete every table whose checkbox is ticked.
  $("#deleteSelected").on("click", function () {
    var ids = [];
    $("#manageList .manage-check:checked").each(function () {
      ids.push($(this).closest("li").data("target"));
    });
    if (ids.length === 0) {
      flashManageMsg("Tick at least one table first.");
      return;
    }
    ids.forEach(closeTab);
  });

  // Delete every generated table at once.
  $("#deleteAll").on("click", function () {
    var ids = [];
    $("#manageList li").each(function () {
      ids.push($(this).data("target"));
    });
    if (ids.length === 0) {
      flashManageMsg("There are no tables to delete.");
      return;
    }
    ids.forEach(closeTab);
  });
}

/* Add one row (checkbox + label + Delete) to the Manage Tables list. */
function addManageEntry(panelId, label) {
  var li = $('<li data-target="' + panelId + '"></li>');

  var box = $('<label class="manage-row"></label>');
  box.append('<input type="checkbox" class="manage-check">');
  box.append($('<span></span>').text(" " + label));

  var del = $('<button type="button" class="manage-del">Delete</button>');
  del.attr("data-target", panelId);

  li.append(box).append(del);
  $("#manageList").append(li);
  refreshManageBox();
}

/* Remove a tab (its nav entry, its panel, and its Manage Tables row). */
function closeTab(panelId) {
  // Remove the navigation <li> that links to this panel.
  $("#tabs > ul > li").filter(function () {
    return $(this).find("a").attr("href") === "#" + panelId;
  }).remove();

  // Remove the panel itself and the Manage Tables row.
  $("#" + panelId).remove();
  $('#manageList li[data-target="' + panelId + '"]').remove();

  // jQuery UI re-reads the DOM; if the closed tab was active it activates the
  // next one. We make sure something stays selected (fall back to Controls).
  $("#tabs").tabs("refresh");
  if ($("#tabs").tabs("option", "active") === false) {
    $("#tabs").tabs("option", "active", 0);
  }

  refreshManageBox();
}

/* Show or hide the "empty" hint and the bulk buttons based on the list. */
function refreshManageBox() {
  if ($("#manageList li").length === 0) {
    $("#manageEmpty").show();
    $("#manageButtons").addClass("hidden");
  } else {
    $("#manageEmpty").hide();
    $("#manageButtons").removeClass("hidden");
  }
}

/* Briefly show a small note next to the bulk-delete buttons. */
function flashManageMsg(text) {
  var msg = $("#manageMsg").text(text);
  setTimeout(function () { msg.text(""); }, 2500);
}


/* =========================================================================
   SHARED: build a multiplication <table> element (used by preview AND tabs)
   ========================================================================= */
function buildTable(minCol, maxCol, minRow, maxRow) {
  var table = document.createElement("table");

  // ----- Top header row (inside <thead> for the sticky CSS) -----
  var thead = document.createElement("thead");
  var headerRow = document.createElement("tr");

  var corner = document.createElement("th");
  corner.textContent = "x";
  corner.className = "corner";
  headerRow.appendChild(corner);

  for (var col = minCol; col <= maxCol; col++) {
    var topHeader = document.createElement("th");
    topHeader.textContent = col;
    headerRow.appendChild(topHeader);
  }
  thead.appendChild(headerRow);
  table.appendChild(thead);

  // ----- One row per row value (inside <tbody>) -----
  var tbody = document.createElement("tbody");
  for (var row = minRow; row <= maxRow; row++) {
    var tableRow = document.createElement("tr");

    var rowHeader = document.createElement("th");
    rowHeader.textContent = row;
    rowHeader.className = "row-header";
    tableRow.appendChild(rowHeader);

    for (var c = minCol; c <= maxCol; c++) {
      var cell = document.createElement("td");
      cell.textContent = row * c;
      tableRow.appendChild(cell);
    }
    tbody.appendChild(tableRow);
  }
  table.appendChild(tbody);

  return table;
}
