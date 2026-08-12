/**
 * The live host site this dashboard annotates. Pin rows deep-link to its section
 * anchors — and that link is not decoration. D-D3 rejected embedding the host page
 * in an iframe precisely because this link supplies the spatial context instead;
 * without it the dashboard collapses back into an abstract list and the decision
 * is void. Defined once here, never rebuilt per row.
 */
export const HOST_BASE = "https://civanorak.vercel.app";

/** Deep link to a section anchor on the live site (e.g. .../#systems/orkestra). */
export const sectionUrl = (section: string): string => `${HOST_BASE}/#${section}`;
