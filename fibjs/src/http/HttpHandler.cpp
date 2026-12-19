/*
 * HttpHandler.cpp
 *
 *  Created on: Aug 26, 2012
 *      Author: lion
 */

#include "object.h"
#include "HttpHandler.h"
#include "HttpRequest.h"
#include "BufferedStream.h"
#include "JSHandler.h"
#include "ifs/mq.h"
#include "Buffer.h"
#include "MemoryStream.h"
#include "version.h"
#include "ifs/zlib.h"
#include "ifs/console.h"
#include "union_helpers.h"
#include "utils.h"
#include "Isolate.h"

#include <stdlib.h>
#include <cmath>
#include <string>
#include <vector>

namespace fibjs {

static const char* s_zipTypes[] = {
    "application/3gpdash-qoe-report+xml",
    "application/3gpp-ims+xml",
    "application/activity+json",
    "application/alto-costmap+json",
    "application/alto-costmapfilter+json",
    "application/alto-directory+json",
    "application/alto-endpointcost+json",
    "application/alto-endpointcostparams+json",
    "application/alto-endpointprop+json",
    "application/alto-endpointpropparams+json",
    "application/alto-error+json",
    "application/alto-networkmap+json",
    "application/alto-networkmapfilter+json",
    "application/atom+xml",
    "application/atomcat+xml",
    "application/atomdeleted+xml",
    "application/atomsvc+xml",
    "application/atsc-dwd+xml",
    "application/atsc-held+xml",
    "application/atsc-rsat+xml",
    "application/auth-policy+xml",
    "application/beep+xml",
    "application/calendar+json",
    "application/calendar+xml",
    "application/ccmp+xml",
    "application/ccxml+xml",
    "application/cdfx+xml",
    "application/cea-2018+xml",
    "application/cellml+xml",
    "application/clue_info+xml",
    "application/cnrp+xml",
    "application/coap-group+json",
    "application/conference-info+xml",
    "application/cpl+xml",
    "application/csta+xml",
    "application/cstadata+xml",
    "application/csvm+json",
    "application/dart",
    "application/dash+xml",
    "application/davmount+xml",
    "application/dialog-info+xml",
    "application/dicom+json",
    "application/dicom+xml",
    "application/dns+json",
    "application/docbook+xml",
    "application/dskpp+xml",
    "application/dssc+xml",
    "application/ecmascript",
    "application/emergencycalldata.comment+xml",
    "application/emergencycalldata.control+xml",
    "application/emergencycalldata.deviceinfo+xml",
    "application/emergencycalldata.providerinfo+xml",
    "application/emergencycalldata.serviceinfo+xml",
    "application/emergencycalldata.subscriberinfo+xml",
    "application/emergencycalldata.veds+xml",
    "application/emma+xml",
    "application/emotionml+xml",
    "application/epp+xml",
    "application/expect-ct-report+json",
    "application/fdt+xml",
    "application/fhir+json",
    "application/fhir+xml",
    "application/fido.trusted-apps+json",
    "application/framework-attributes+xml",
    "application/geo+json",
    "application/geoxacml+xml",
    "application/gml+xml",
    "application/gpx+xml",
    "application/held+xml",
    "application/ibe-key-request+xml",
    "application/ibe-pkg-reply+xml",
    "application/im-iscomposing+xml",
    "application/inkml+xml",
    "application/its+xml",
    "application/javascript",
    "application/jf2feed+json",
    "application/jose+json",
    "application/jrd+json",
    "application/json",
    "application/json-patch+json",
    "application/jsonml+json",
    "application/jwk+json",
    "application/jwk-set+json",
    "application/kpml-request+xml",
    "application/kpml-response+xml",
    "application/ld+json",
    "application/lgr+xml",
    "application/load-control+xml",
    "application/lost+xml",
    "application/lostsync+xml",
    "application/mads+xml",
    "application/manifest+json",
    "application/marcxml+xml",
    "application/mathml+xml",
    "application/mathml-content+xml",
    "application/mathml-presentation+xml",
    "application/mbms-associated-procedure-description+xml",
    "application/mbms-deregister+xml",
    "application/mbms-envelope+xml",
    "application/mbms-msk+xml",
    "application/mbms-msk-response+xml",
    "application/mbms-protection-description+xml",
    "application/mbms-reception-report+xml",
    "application/mbms-register+xml",
    "application/mbms-register-response+xml",
    "application/mbms-schedule+xml",
    "application/mbms-user-service-description+xml",
    "application/media-policy-dataset+xml",
    "application/media_control+xml",
    "application/mediaservercontrol+xml",
    "application/merge-patch+json",
    "application/metalink+xml",
    "application/metalink4+xml",
    "application/mets+xml",
    "application/mmt-aei+xml",
    "application/mmt-usd+xml",
    "application/mods+xml",
    "application/mrb-consumer+xml",
    "application/mrb-publish+xml",
    "application/msc-ivr+xml",
    "application/msc-mixer+xml",
    "application/mud+json",
    "application/nlsml+xml",
    "application/odm+xml",
    "application/oebps-package+xml",
    "application/omdoc+xml",
    "application/p2p-overlay+xml",
    "application/patch-ops-error+xml",
    "application/pidf+xml",
    "application/pidf-diff+xml",
    "application/pls+xml",
    "application/poc-settings+xml",
    "application/postscript",
    "application/ppsp-tracker+json",
    "application/problem+json",
    "application/problem+xml",
    "application/provenance+xml",
    "application/prs.xsf+xml",
    "application/pskc+xml",
    "application/raml+yaml",
    "application/rdap+json",
    "application/rdf+xml",
    "application/reginfo+xml",
    "application/reputon+json",
    "application/resource-lists+xml",
    "application/resource-lists-diff+xml",
    "application/rfc+xml",
    "application/rlmi+xml",
    "application/rls-services+xml",
    "application/route-apd+xml",
    "application/route-s-tsid+xml",
    "application/route-usd+xml",
    "application/rsd+xml",
    "application/rss+xml",
    "application/rtf",
    "application/samlassertion+xml",
    "application/samlmetadata+xml",
    "application/sbml+xml",
    "application/scaip+xml",
    "application/scim+json",
    "application/senml+json",
    "application/senml+xml",
    "application/sensml+json",
    "application/sensml+xml",
    "application/sep+xml",
    "application/shf+xml",
    "application/simple-filter+xml",
    "application/smil+xml",
    "application/soap+xml",
    "application/sparql-results+xml",
    "application/spirits-event+xml",
    "application/srgs+xml",
    "application/sru+xml",
    "application/ssdl+xml",
    "application/ssml+xml",
    "application/stix+json",
    "application/swid+xml",
    "application/tar",
    "application/taxii+json",
    "application/tei+xml",
    "application/thraud+xml",
    "application/tlsrpt+json",
    "application/toml",
    "application/ttml+xml",
    "application/urc-grpsheet+xml",
    "application/urc-ressheet+xml",
    "application/urc-targetdesc+xml",
    "application/urc-uisocketdesc+xml",
    "application/vcard+json",
    "application/vcard+xml",
    "application/vnd.1000minds.decision-model+xml",
    "application/vnd.3gpp-prose+xml",
    "application/vnd.3gpp-prose-pc3ch+xml",
    "application/vnd.3gpp.access-transfer-events+xml",
    "application/vnd.3gpp.bsf+xml",
    "application/vnd.3gpp.gmop+xml",
    "application/vnd.3gpp.mcdata-affiliation-command+xml",
    "application/vnd.3gpp.mcdata-info+xml",
    "application/vnd.3gpp.mcdata-service-config+xml",
    "application/vnd.3gpp.mcdata-ue-config+xml",
    "application/vnd.3gpp.mcdata-user-profile+xml",
    "application/vnd.3gpp.mcptt-affiliation-command+xml",
    "application/vnd.3gpp.mcptt-floor-request+xml",
    "application/vnd.3gpp.mcptt-info+xml",
    "application/vnd.3gpp.mcptt-location-info+xml",
    "application/vnd.3gpp.mcptt-mbms-usage-info+xml",
    "application/vnd.3gpp.mcptt-service-config+xml",
    "application/vnd.3gpp.mcptt-signed+xml",
    "application/vnd.3gpp.mcptt-ue-config+xml",
    "application/vnd.3gpp.mcptt-ue-init-config+xml",
    "application/vnd.3gpp.mcptt-user-profile+xml",
    "application/vnd.3gpp.mcvideo-affiliation-command+xml",
    "application/vnd.3gpp.mcvideo-affiliation-info+xml",
    "application/vnd.3gpp.mcvideo-info+xml",
    "application/vnd.3gpp.mcvideo-location-info+xml",
    "application/vnd.3gpp.mcvideo-mbms-usage-info+xml",
    "application/vnd.3gpp.mcvideo-service-config+xml",
    "application/vnd.3gpp.mcvideo-transmission-request+xml",
    "application/vnd.3gpp.mcvideo-ue-config+xml",
    "application/vnd.3gpp.mcvideo-user-profile+xml",
    "application/vnd.3gpp.mid-call+xml",
    "application/vnd.3gpp.sms+xml",
    "application/vnd.3gpp.srvcc-ext+xml",
    "application/vnd.3gpp.srvcc-info+xml",
    "application/vnd.3gpp.state-and-event-info+xml",
    "application/vnd.3gpp.ussd+xml",
    "application/vnd.3gpp2.bcmcsinfo+xml",
    "application/vnd.adobe.xdp+xml",
    "application/vnd.amadeus+json",
    "application/vnd.amundsen.maze+xml",
    "application/vnd.api+json",
    "application/vnd.apothekende.reservation+json",
    "application/vnd.apple.installer+xml",
    "application/vnd.artisan+json",
    "application/vnd.avalon+json",
    "application/vnd.avistar+xml",
    "application/vnd.balsamiq.bmml+xml",
    "application/vnd.bbf.usp.msg+json",
    "application/vnd.bekitzur-stech+json",
    "application/vnd.biopax.rdf+xml",
    "application/vnd.byu.uapi+json",
    "application/vnd.capasystems-pg+json",
    "application/vnd.chemdraw+xml",
    "application/vnd.citationstyles.style+xml",
    "application/vnd.collection+json",
    "application/vnd.collection.doc+json",
    "application/vnd.collection.next+json",
    "application/vnd.coreos.ignition+json",
    "application/vnd.criticaltools.wbs+xml",
    "application/vnd.cryptii.pipe+json",
    "application/vnd.ctct.ws+xml",
    "application/vnd.cyan.dean.root+xml",
    "application/vnd.dart",
    "application/vnd.datapackage+json",
    "application/vnd.dataresource+json",
    "application/vnd.dece.ttml+xml",
    "application/vnd.dm.delegation+xml",
    "application/vnd.document+json",
    "application/vnd.drive+json",
    "application/vnd.dvb.notif-aggregate-root+xml",
    "application/vnd.dvb.notif-container+xml",
    "application/vnd.dvb.notif-generic+xml",
    "application/vnd.dvb.notif-ia-msglist+xml",
    "application/vnd.dvb.notif-ia-registration-request+xml",
    "application/vnd.dvb.notif-ia-registration-response+xml",
    "application/vnd.dvb.notif-init+xml",
    "application/vnd.emclient.accessrequest+xml",
    "application/vnd.eprints.data+xml",
    "application/vnd.eszigno3+xml",
    "application/vnd.etsi.aoc+xml",
    "application/vnd.etsi.cug+xml",
    "application/vnd.etsi.iptvcommand+xml",
    "application/vnd.etsi.iptvdiscovery+xml",
    "application/vnd.etsi.iptvprofile+xml",
    "application/vnd.etsi.iptvsad-bc+xml",
    "application/vnd.etsi.iptvsad-cod+xml",
    "application/vnd.etsi.iptvsad-npvr+xml",
    "application/vnd.etsi.iptvservice+xml",
    "application/vnd.etsi.iptvsync+xml",
    "application/vnd.etsi.iptvueprofile+xml",
    "application/vnd.etsi.mcid+xml",
    "application/vnd.etsi.overload-control-policy-dataset+xml",
    "application/vnd.etsi.pstn+xml",
    "application/vnd.etsi.sci+xml",
    "application/vnd.etsi.simservs+xml",
    "application/vnd.etsi.tsl+xml",
    "application/vnd.futoin+json",
    "application/vnd.geo+json",
    "application/vnd.geocube+xml",
    "application/vnd.google-earth.kml+xml",
    "application/vnd.gov.sk.e-form+xml",
    "application/vnd.gov.sk.xmldatacontainer+xml",
    "application/vnd.hal+json",
    "application/vnd.hal+xml",
    "application/vnd.handheld-entertainment+xml",
    "application/vnd.hc+json",
    "application/vnd.heroku+json",
    "application/vnd.hyper+json",
    "application/vnd.hyper-item+json",
    "application/vnd.hyperdrive+json",
    "application/vnd.ims.lis.v2.result+json",
    "application/vnd.ims.lti.v2.toolconsumerprofile+json",
    "application/vnd.ims.lti.v2.toolproxy+json",
    "application/vnd.ims.lti.v2.toolproxy.id+json",
    "application/vnd.ims.lti.v2.toolsettings+json",
    "application/vnd.ims.lti.v2.toolsettings.simple+json",
    "application/vnd.informedcontrol.rms+xml",
    "application/vnd.infotech.project+xml",
    "application/vnd.iptc.g2.catalogitem+xml",
    "application/vnd.iptc.g2.conceptitem+xml",
    "application/vnd.iptc.g2.knowledgeitem+xml",
    "application/vnd.iptc.g2.newsitem+xml",
    "application/vnd.iptc.g2.newsmessage+xml",
    "application/vnd.iptc.g2.packageitem+xml",
    "application/vnd.iptc.g2.planningitem+xml",
    "application/vnd.irepository.package+xml",
    "application/vnd.las.las+json",
    "application/vnd.las.las+xml",
    "application/vnd.leap+json",
    "application/vnd.liberty-request+xml",
    "application/vnd.llamagraphics.life-balance.exchange+xml",
    "application/vnd.marlin.drm.actiontoken+xml",
    "application/vnd.marlin.drm.conftoken+xml",
    "application/vnd.marlin.drm.license+xml",
    "application/vnd.mason+json",
    "application/vnd.micro+json",
    "application/vnd.miele+json",
    "application/vnd.mozilla.xul+xml",
    "application/vnd.ms-fontobject",
    "application/vnd.ms-office.activex+xml",
    "application/vnd.ms-opentype",
    "application/vnd.ms-playready.initiator+xml",
    "application/vnd.ms-printdevicecapabilities+xml",
    "application/vnd.ms-printing.printticket+xml",
    "application/vnd.ms-printschematicket+xml",
    "application/vnd.nearst.inv+json",
    "application/vnd.nokia.conml+xml",
    "application/vnd.nokia.iptv.config+xml",
    "application/vnd.nokia.landmark+xml",
    "application/vnd.nokia.landmarkcollection+xml",
    "application/vnd.nokia.n-gage.ac+xml",
    "application/vnd.nokia.pcd+xml",
    "application/vnd.oftn.l10n+json",
    "application/vnd.oipf.contentaccessdownload+xml",
    "application/vnd.oipf.contentaccessstreaming+xml",
    "application/vnd.oipf.dae.svg+xml",
    "application/vnd.oipf.dae.xhtml+xml",
    "application/vnd.oipf.mippvcontrolmessage+xml",
    "application/vnd.oipf.spdiscovery+xml",
    "application/vnd.oipf.spdlist+xml",
    "application/vnd.oipf.ueprofile+xml",
    "application/vnd.oipf.userprofile+xml",
    "application/vnd.oma.bcast.associated-procedure-parameter+xml",
    "application/vnd.oma.bcast.drm-trigger+xml",
    "application/vnd.oma.bcast.imd+xml",
    "application/vnd.oma.bcast.notification+xml",
    "application/vnd.oma.bcast.sgdd+xml",
    "application/vnd.oma.bcast.smartcard-trigger+xml",
    "application/vnd.oma.bcast.sprov+xml",
    "application/vnd.oma.cab-address-book+xml",
    "application/vnd.oma.cab-feature-handler+xml",
    "application/vnd.oma.cab-pcc+xml",
    "application/vnd.oma.cab-subs-invite+xml",
    "application/vnd.oma.cab-user-prefs+xml",
    "application/vnd.oma.dd2+xml",
    "application/vnd.oma.drm.risd+xml",
    "application/vnd.oma.group-usage-list+xml",
    "application/vnd.oma.lwm2m+json",
    "application/vnd.oma.pal+xml",
    "application/vnd.oma.poc.detailed-progress-report+xml",
    "application/vnd.oma.poc.final-report+xml",
    "application/vnd.oma.poc.groups+xml",
    "application/vnd.oma.poc.invocation-descriptor+xml",
    "application/vnd.oma.poc.optimized-progress-report+xml",
    "application/vnd.oma.scidm.messages+xml",
    "application/vnd.oma.xcap-directory+xml",
    "application/vnd.omads-email+xml",
    "application/vnd.omads-file+xml",
    "application/vnd.omads-folder+xml",
    "application/vnd.openblox.game+xml",
    "application/vnd.openstreetmap.data+xml",
    "application/vnd.openxmlformats-officedocument.custom-properties+xml",
    "application/vnd.openxmlformats-officedocument.customxmlproperties+xml",
    "application/vnd.openxmlformats-officedocument.drawing+xml",
    "application/vnd.openxmlformats-officedocument.drawingml.chart+xml",
    "application/vnd.openxmlformats-officedocument.drawingml.chartshapes+xml",
    "application/vnd.openxmlformats-officedocument.drawingml.diagramcolors+xml",
    "application/vnd.openxmlformats-officedocument.drawingml.diagramdata+xml",
    "application/vnd.openxmlformats-officedocument.drawingml.diagramlayout+xml",
    "application/vnd.openxmlformats-officedocument.drawingml.diagramstyle+xml",
    "application/vnd.openxmlformats-officedocument.extended-properties+xml",
    "application/vnd.openxmlformats-officedocument.presentationml.commentauthors+xml",
    "application/vnd.openxmlformats-officedocument.presentationml.comments+xml",
    "application/vnd.openxmlformats-officedocument.presentationml.handoutmaster+xml",
    "application/vnd.openxmlformats-officedocument.presentationml.notesmaster+xml",
    "application/vnd.openxmlformats-officedocument.presentationml.notesslide+xml",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml",
    "application/vnd.openxmlformats-officedocument.presentationml.presprops+xml",
    "application/vnd.openxmlformats-officedocument.presentationml.slide+xml",
    "application/vnd.openxmlformats-officedocument.presentationml.slidelayout+xml",
    "application/vnd.openxmlformats-officedocument.presentationml.slidemaster+xml",
    "application/vnd.openxmlformats-officedocument.presentationml.slideshow.main+xml",
    "application/vnd.openxmlformats-officedocument.presentationml.slideupdateinfo+xml",
    "application/vnd.openxmlformats-officedocument.presentationml.tablestyles+xml",
    "application/vnd.openxmlformats-officedocument.presentationml.tags+xml",
    "application/vnd.openxmlformats-officedocument.presentationml.template.main+xml",
    "application/vnd.openxmlformats-officedocument.presentationml.viewprops+xml",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.calcchain+xml",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.chartsheet+xml",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.comments+xml",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.connections+xml",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.dialogsheet+xml",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.externallink+xml",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.pivotcachedefinition+xml",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.pivotcacherecords+xml",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.pivottable+xml",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.querytable+xml",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.revisionheaders+xml",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.revisionlog+xml",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sharedstrings+xml",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheetmetadata+xml",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.tablesinglecells+xml",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.template.main+xml",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.usernames+xml",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.volatiledependencies+xml",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml",
    "application/vnd.openxmlformats-officedocument.theme+xml",
    "application/vnd.openxmlformats-officedocument.themeoverride+xml",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document.glossary+xml",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.endnotes+xml",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.fonttable+xml",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.websettings+xml",
    "application/vnd.openxmlformats-package.core-properties+xml",
    "application/vnd.openxmlformats-package.digital-signature-xmlsignature+xml",
    "application/vnd.openxmlformats-package.relationships+xml",
    "application/vnd.oracle.resource+json",
    "application/vnd.otps.ct-kip+xml",
    "application/vnd.pagerduty+json",
    "application/vnd.poc.group-advertisement+xml",
    "application/vnd.pwg-xhtml-print+xml",
    "application/vnd.radisys.moml+xml",
    "application/vnd.radisys.msml+xml",
    "application/vnd.radisys.msml-audit+xml",
    "application/vnd.radisys.msml-audit-conf+xml",
    "application/vnd.radisys.msml-audit-conn+xml",
    "application/vnd.radisys.msml-audit-dialog+xml",
    "application/vnd.radisys.msml-audit-stream+xml",
    "application/vnd.radisys.msml-conf+xml",
    "application/vnd.radisys.msml-dialog+xml",
    "application/vnd.radisys.msml-dialog-base+xml",
    "application/vnd.radisys.msml-dialog-fax-detect+xml",
    "application/vnd.radisys.msml-dialog-fax-sendrecv+xml",
    "application/vnd.radisys.msml-dialog-group+xml",
    "application/vnd.radisys.msml-dialog-speech+xml",
    "application/vnd.radisys.msml-dialog-transform+xml",
    "application/vnd.recordare.musicxml+xml",
    "application/vnd.restful+json",
    "application/vnd.route66.link66+xml",
    "application/vnd.shootproof+json",
    "application/vnd.shopkick+json",
    "application/vnd.siren+json",
    "application/vnd.software602.filler.form+xml",
    "application/vnd.solent.sdkm+xml",
    "application/vnd.sun.wadl+xml",
    "application/vnd.syncml+xml",
    "application/vnd.syncml.dm+xml",
    "application/vnd.syncml.dmddf+xml",
    "application/vnd.syncml.dmtnds+xml",
    "application/vnd.tableschema+json",
    "application/vnd.think-cell.ppttc+json",
    "application/vnd.tmd.mediaflex.api+xml",
    "application/vnd.uoml+xml",
    "application/vnd.vel+json",
    "application/vnd.wv.csp+xml",
    "application/vnd.wv.ssp+xml",
    "application/vnd.xacml+json",
    "application/vnd.xmi+xml",
    "application/vnd.yamaha.openscoreformat.osfpvg+xml",
    "application/vnd.zzazz.deck+xml",
    "application/voicexml+xml",
    "application/voucher-cms+json",
    "application/wasm",
    "application/watcherinfo+xml",
    "application/webpush-options+json",
    "application/wsdl+xml",
    "application/wspolicy+xml",
    "application/x-dtbncx+xml",
    "application/x-dtbook+xml",
    "application/x-dtbresource+xml",
    "application/x-httpd-php",
    "application/x-javascript",
    "application/x-ns-proxy-autoconfig",
    "application/x-sh",
    "application/x-tar",
    "application/x-virtualbox-hdd",
    "application/x-virtualbox-ova",
    "application/x-virtualbox-ovf",
    "application/x-virtualbox-vbox",
    "application/x-virtualbox-vdi",
    "application/x-virtualbox-vhd",
    "application/x-virtualbox-vmdk",
    "application/x-web-app-manifest+json",
    "application/x-www-form-urlencoded",
    "application/x-xliff+xml",
    "application/xacml+xml",
    "application/xaml+xml",
    "application/xcap-att+xml",
    "application/xcap-caps+xml",
    "application/xcap-diff+xml",
    "application/xcap-el+xml",
    "application/xcap-error+xml",
    "application/xcap-ns+xml",
    "application/xcon-conference-info+xml",
    "application/xcon-conference-info-diff+xml",
    "application/xenc+xml",
    "application/xhtml+xml",
    "application/xhtml-voice+xml",
    "application/xliff+xml",
    "application/xml",
    "application/xml-dtd",
    "application/xml-patch+xml",
    "application/xmpp+xml",
    "application/xop+xml",
    "application/xproc+xml",
    "application/xslt+xml",
    "application/xspf+xml",
    "application/xv+xml",
    "application/yang-data+json",
    "application/yang-data+xml",
    "application/yang-patch+json",
    "application/yang-patch+xml",
    "application/yin+xml",
    "font/otf",
    "font/ttf",
    "image/bmp",
    "image/svg+xml",
    "image/vnd.adobe.photoshop",
    "image/x-icon",
    "image/x-ms-bmp",
    "message/imdn+xml",
    "message/rfc822",
    "model/gltf+json",
    "model/gltf-binary",
    "model/vnd.collada+xml",
    "model/vnd.moml+xml",
    "model/x3d+xml",
    "x-shader/x-fragment",
    "x-shader/x-vertex"
};

static int32_t mt_cmp(const void* p, const void* q)
{
    return qstricmp(*(const char**)p, *(const char**)q);
}

// Below 1 KiB the gzip container plus the extra response header cost more than
// the bytes saved; above 1 MiB compressing every response is too expensive for
// the event-loop thread. Static assets above the cap should be pre-compressed.
static const int64_t kMinEncodeSize = 1024;
static const int64_t kMaxEncodeSize = 1024 * 1024;

static void trim_ascii(std::string& s)
{
    size_t b = 0;
    size_t e = s.size();

    while (b < e && (s[b] == ' ' || s[b] == '\t'))
        b++;
    while (e > b && (s[e - 1] == ' ' || s[e - 1] == '\t'))
        e--;

    s = s.substr(b, e - b);
}

// Parses the ";q=..." parameters of one Accept-Encoding element. An absent
// value counts as 0, which is what "q=" begins to mean for a refusal.
static bool q_is_zero(const std::string& params)
{
    size_t pos = 0;

    while (pos <= params.size()) {
        size_t semi = params.find(';', pos);
        std::string item = params.substr(pos,
            semi == std::string::npos ? std::string::npos : semi - pos);
        size_t eq = item.find('=');

        if (eq != std::string::npos) {
            std::string key = item.substr(0, eq);
            trim_ascii(key);

            if (!qstricmp(key.c_str(), "q")) {
                std::string val = item.substr(eq + 1);
                trim_ascii(val);
                return val.empty() || atof(val.c_str()) <= 0;
            }
        }

        if (semi == std::string::npos)
            break;
        pos = semi + 1;
    }

    return false;
}

// Finds one coding token in Accept-Encoding. `zero` reports q=0, which means
// the client explicitly refuses that coding.
static bool find_coding(const std::string& header, const char* coding, bool& zero)
{
    size_t pos = 0;

    while (pos <= header.size()) {
        size_t comma = header.find(',', pos);
        std::string item = header.substr(pos,
            comma == std::string::npos ? std::string::npos : comma - pos);
        size_t semi = item.find(';');
        std::string name = item.substr(0, semi);
        trim_ascii(name);

        if (!qstricmp(name.c_str(), coding)) {
            zero = semi != std::string::npos && q_is_zero(item.substr(semi + 1));
            return true;
        }

        if (comma == std::string::npos)
            break;
        pos = comma + 1;
    }

    return false;
}

// Prefers gzip, falls back to deflate. q=0 excludes a coding and '*' covers
// the codings that were not listed explicitly.
static int32_t select_encoding(const exlib::string& hdr)
{
    std::string header(hdr.c_str(), hdr.length());
    bool gzip_zero = false;
    bool deflate_zero = false;
    bool star_zero = false;

    bool has_gzip = find_coding(header, "gzip", gzip_zero);
    if (!has_gzip)
        has_gzip = find_coding(header, "x-gzip", gzip_zero);
    bool has_deflate = find_coding(header, "deflate", deflate_zero);
    bool has_star = find_coding(header, "*", star_zero);

    bool star_allows = has_star && !star_zero;
    bool gzip_allowed = has_gzip ? !gzip_zero : star_allows;
    bool deflate_allowed = has_deflate ? !deflate_zero : star_allows;

    if (gzip_allowed)
        return 1;
    if (deflate_allowed)
        return 2;
    return 0;
}

// Returns true when the response carries a media type that benefits from a
// content coding. Parameters such as "; charset=utf-8" are stripped first so
// "<type>; charset=..." matches the same table entry as "<type>".
static bool is_compressible_type(HttpMessage_base* rep)
{
    exlib::string hdr;

    if (firstHeaderValue(rep, "Content-Type", hdr).is_return_null())
        return false;

    std::string contentType(hdr.c_str(), hdr.length());
    size_t semi = contentType.find(';');
    if (semi != std::string::npos)
        contentType = contentType.substr(0, semi);
    trim_ascii(contentType);

    const char* pKey = contentType.c_str();

    return !qstricmp(contentType.c_str(), "text/", 5)
        || bsearch(&pKey, &s_zipTypes, ARRAYSIZE(s_zipTypes),
               sizeof(pKey), mt_cmp)
            != NULL;
}

static void append_vary(HttpMessage* msg, const char* token)
{
    obj_ptr<NArray> values;

    if (msg->allHeader("Vary", values).ok() && values) {
        int32_t len = values->length();

        for (int32_t i = 0; i < len; i++) {
            Variant v;
            values->_indexed_getter(i, v);

            if (qstristr(v.string().c_str(), token))
                return;
        }
    }

    msg->appendHeaderString("Vary", token);
}

static void append_vary_accept_encoding(HttpMessage* msg)
{
    append_vary(msg, "Accept-Encoding");
}

// The Date header has one-second resolution. Under load most responses share
// the second, so format it once per second per thread instead of once per
// response.
static void append_date_header(HttpMessage* msg, date_t& d)
{
    static thread_local int64_t s_second = -1;
    static thread_local exlib::string s_value;

    int64_t second = (int64_t)(d.date() / 1000);
    if (second != s_second) {
        d.toGMTString(s_value);
        s_second = second;
    }

    msg->appendHeaderString("Date", s_value);
}

// Long, constant header values are kept as shared strings: copying one only
// bumps the buffer refcount, while a literal argument would allocate a copy on
// every response.
static const exlib::string s_default_cache_control("no-cache, no-store");
static const exlib::string s_default_expires("Thu, 01 Jan 1970 00:00:00 GMT");

static bool origin_allowed(const std::vector<exlib::string>& origins,
    const exlib::string& origin)
{
    if (origins.empty())
        return true;

    for (auto& allowed : origins)
        if (allowed == "*" || !qstricmp(allowed.c_str(), origin.c_str()))
            return true;

    return false;
}

result_t HttpHandler_base::_new(Union_HttpHandler_hdlr hdlr, obj_ptr<HttpHandler_base>& retVal,
    v8::Local<v8::Object> This)
{
    obj_ptr<Handler_base> handler;
    result_t hr = handler_from_union(hdlr, handler);
    if (hr.failed())
        return hr;

    obj_ptr<HttpHandler> ht_hdlr = new HttpHandler();
    ht_hdlr->wrap(This);
    ht_hdlr->set_handler(handler);

    retVal = ht_hdlr;

    return result_t();
}

HttpHandler::HttpHandler()
    : m_crossDomain(false)
    , m_allowCredentials(false)
    , m_maxHeadersCount(128)
    , m_maxHeaderSize(8192)
    , m_maxBodySize(64)
    , m_enableEncoding(false)
{
    m_serverName = "fibjs/";
    m_serverName.append(fibjs_version);
}

result_t HttpHandler::isRouting(bool& retVal)
{
    retVal = false;
    return result_t();
}

result_t HttpHandler::invoke(object_base* v, obj_ptr<Handler_base>& retVal,
    AsyncHandle ac)
{
    class asyncInvoke : public AsyncState {
    public:
        asyncInvoke(HttpHandler* pThis, Stream_base* stm, AsyncHandle ac)
            : AsyncState(ac)
            , m_pThis(pThis)
            , m_stm(stm)
            , m_hdlr(pThis->m_hdlr.load())
            , m_config(pThis->snapshotConfig())
            , m_options(false)
            , m_head(false)
        {
            m_stmBuffered = new BufferedStream(stm);
            m_stmBuffered->set_EOL("\r\n");

            m_req = new HttpRequest();
            m_req->get_response(m_rep);

            m_req->set_maxHeadersCount(m_config.maxHeadersCount);
            m_req->set_maxBodySize(m_config.maxBodySize);

            init(read);
        }

        ON_STATE(asyncInvoke, read)
        {
            bool bKeepAlive = false;

            m_rep->get_keepAlive(bKeepAlive);

            if (!bKeepAlive)
                return next(result_t::return_null());

            m_options = false;
            m_head = false;

            m_zip.Release();
            m_body.Release();

            m_req->clear();
            return m_req->readFrom(m_stmBuffered, nullptr, next(invoke));
        }

        ON_STATE(asyncInvoke, invoke)
        {
            if (n.is_return_null())
                return next(result_t::return_null());

            exlib::string str;
            // the IDL header setters return the message for chaining; internal
            // callers that ignore it pass a throwaway slot
            obj_ptr<HttpMessage_base> hdrRet;

            HttpMessage* req_msg = m_req.As<HttpRequest>()->message();
            HttpMessage* rep_msg = m_rep.As<HttpResponse>()->m_message.get();

            // The parser already validated the protocol and derived keep-alive
            // from it; the response only copies both, so neither check has to
            // run again (set_protocol would re-validate and derive a
            // keep-alive that the next line overwrites anyway).
            rep_msg->m_protocol = req_msg->m_protocol;
            rep_msg->m_keepAlive = req_msg->m_keepAlive;

            // RFC 9112: an HTTP/1.1 request without Host cannot be routed and
            // is answered with 400 instead of reaching the handler.
            if (!qstricmp(req_msg->m_protocol.c_str(), "http/1.1")) {
                bool hasHost = false;
                m_req->hasHeader("Host", hasHost);

                if (!hasHost) {
                    m_rep->clear();
                    m_rep->set_protocol(req_msg->m_protocol);
                    m_rep->set_keepAlive(false);
                    m_rep->set_statusCode(400);
                    return next(send);
                }
            }

            m_d.now();

            if (m_config.crossDomain) {
                exlib::string origin;

                if (!firstHeaderValue(m_req, "origin", origin).is_return_null()) {
                    if (origin_allowed(m_config.allowOrigins, origin)) {
                        m_rep->setHeader("Access-Control-Allow-Origin", origin, hdrRet);
                        if (m_config.allowCredentials)
                            m_rep->setHeader("Access-Control-Allow-Credentials", "true", hdrRet);
                        append_vary(rep_msg, "Origin");

                        m_req->get_method(str);

                        if (!qstricmp(str.c_str(), "options")) {
                            m_options = true;

                            exlib::string reqMethod;
                            if (!firstHeaderValue(m_req, "Access-Control-Request-Method", reqMethod).is_return_null()
                                && !reqMethod.empty())
                                m_rep->setHeader("Access-Control-Allow-Methods", reqMethod, hdrRet);
                            else
                                m_rep->setHeader("Access-Control-Allow-Methods", "*", hdrRet);

                            m_rep->setHeader("Access-Control-Allow-Headers",
                                m_config.allowHeaders, hdrRet);
                            m_rep->setHeader("Access-Control-Max-Age", "1728000", hdrRet);

                            append_vary(rep_msg, "Access-Control-Request-Method");
                            append_vary(rep_msg, "Access-Control-Request-Headers");

                            return next(send);
                        }
                    } else {
                        m_req->get_method(str);

                        if (!qstricmp(str.c_str(), "options")) {
                            m_options = true;
                            return next(send);
                        }
                    }
                }
            }

            return mq_base::invoke(m_hdlr, m_req, next(send));
        }

        ON_STATE(asyncInvoke, send)
        {
            int32_t s;
            date_t d;
            exlib::string str;

            bool sent = false;
            m_rep->get_sent(sent);
            if (sent)
                return next(end);

            HttpMessage* rep_msg = m_rep.As<HttpResponse>()->m_message.get();

            // One pass for the default-header decisions: five lookups would
            // walk the header vector five times.
            HttpMessage::ResponseHeaders hdrState;
            rep_msg->scanResponseHeaders(hdrState);

            if (!hdrState.server)
                rep_msg->appendHeaderString("Server", m_config.serverName);

            d.now();

            m_rep->get_statusCode(s);

            if (s == 200 && !m_options) {
                if (!hdrState.lastModified && !hdrState.expires && !hdrState.cacheControl) {
                    rep_msg->appendHeaderString("Cache-Control", s_default_cache_control);
                    rep_msg->appendHeaderString("Expires", s_default_expires);
                }
            }

            if (!hdrState.date)
                append_date_header(rep_msg, d);

            m_req->get_method(str);
            m_head = !qstricmp(str.c_str(), "head");

            // A 206 response carries a byte range of the unencoded file;
            // applying a content coding to that range would invalidate
            // Content-Range, so range responses are never compressed.
            bool noTransform = hdrState.cacheControl
                && qstristr(hdrState.cacheControlValue.c_str(), "no-transform");

            bool canEncode = m_config.enableEncoding && s != 206 && !noTransform
                && is_compressible_type(m_rep);
            int64_t len = 0;

            // The body length only decides on compression, and for a file body
            // the query costs three lseek syscalls, so it is taken only when
            // content coding applies at all.
            if (canEncode)
                m_rep->get_length(len);

            if (canEncode && len >= kMinEncodeSize && len <= kMaxEncodeSize) {
                exlib::string hdr;

                if (rep_msg->firstHeader("Content-Encoding", hdr)
                        .is_return_null()) {
                    // The representation varies with Accept-Encoding even
                    // when this particular client gets the identity form.
                    append_vary_accept_encoding(rep_msg);

                    if (!firstHeaderValue(m_req, "Accept-Encoding", hdr).is_return_null()) {
                        int32_t type = select_encoding(hdr);

                        if (type != 0) {
                            rep_msg->appendHeaderString("Content-Encoding",
                                type == 1 ? "gzip" : "deflate");

                            if (!m_rep->get_body(m_body).is_return_null() && m_body) {
                                obj_ptr<SeekableStream_base> seekable = SeekableStream_base::getInstance(m_body);
                                if (!seekable)
                                    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("HttpHandler: response body must be seekable for compression.");
                                seekable->rewind();

                                m_zip = new MemoryStream();

                                if (type == 1)
                                    return zlib_base::gzipTo(m_body, m_zip, next(zip));
                                else
                                    return zlib_base::deflateTo(m_body, m_zip, -1, next(zip));
                            }
                        }
                    }
                }
            } else if (m_config.enableEncoding
                && (s == 206 || s == 304)
                && is_compressible_type(m_rep)) {
                // A 206 body or a 304 has no payload of its own, but the
                // representation it refers to still varies with the request's
                // Accept-Encoding. Emit Vary so a shared cache keeps the
                // encoded and identity variants apart.
                append_vary_accept_encoding(rep_msg);
            }

            if (m_head)
                return m_rep.As<HttpResponse>()->sendHeader(m_stm, true, next(end));

            return m_rep->sendTo(m_stm, nullptr, next(end));
        }

        ON_STATE(asyncInvoke, zip)
        {
            m_rep->set_body(m_zip);

            if (m_head)
                return m_rep.As<HttpResponse>()->sendHeader(m_stm, true, next(end));

            return m_rep->sendTo(m_stm, nullptr, next(end));
        }

        ON_STATE(asyncInvoke, end)
        {
            if (!m_body)
                m_rep->get_body(m_body);

            // A memory body has nothing to release: its close() is a no-op, so
            // skipping the async call saves a state round trip on every
            // in-memory response.
            if (!m_body || is_memory_stream(m_body.get()))
                return next(loop);

            return m_body->close(next(loop));
        }

        ON_STATE(asyncInvoke, loop)
        {
            // RFC 9112 9.3 / 9.6: after a 101 the connection switches to the
            // new protocol, so HTTP framing stops and the socket is handed over
            // rather than being read as another request. A Connection: close
            // response likewise ends the loop.
            bool upgrade = false;
            m_rep->get_upgrade(upgrade);
            if (upgrade) {
                m_rep->set_keepAlive(false);
                return next(result_t::return_null());
            }

            return next(read);
        }

        virtual result_t error(result_t v)
        {
            if (at(invoke)) {
                exlib::string err = getResultMessage(v);

                m_req->set_lastError(err);
                errorLog("HttpHandler: " + err);

                exlib::string proto;
                bool keepAlive;
                bool sent;

                m_rep->get_sent(sent);
                if (sent) {
                    m_rep->set_keepAlive(false);
                    return next(result_t::return_null());
                }

                m_req->get_protocol(proto);
                m_req->get_keepAlive(keepAlive);

                m_rep->clear();
                m_rep->set_protocol(proto);
                m_rep->set_keepAlive(keepAlive);
                m_rep->set_statusCode(500);
                return result_t();
            }

            if (at(read)) {
                if (v.is(CALL_E_CLOSED))
                    return next(result_t::return_null());

                int32_t status = 400;
                const ErrorPayload* payload = v.payload();

                if (payload) {
                    if (payload->message.find("body is too huge") != exlib::string::npos)
                        status = 413;
                    else if (payload->message.find("too many headers") != exlib::string::npos
                        || payload->message.find("header block is too large") != exlib::string::npos
                        // BufferedStream::readLine reports an oversized single
                        // header line with this message; it is still a header
                        // limit, so answer 431 rather than a generic 400.
                        || payload->message.find("input data too long") != exlib::string::npos)
                        status = 431;
                }

                m_rep->set_keepAlive(false);
                m_rep->set_statusCode(status);
                if (status == 431)
                    m_rep->set_statusMessage("Request Header Fields Too Large");
                next(send);
                m_d.now();
                return result_t();
            }

            // A failure while compressing or sending cannot be turned into a
            // normal response once headers may have been selected; close the
            // connection instead of leaving the peer with a half response.
            if (at(send) || at(zip)) {
                m_rep->set_keepAlive(false);
                return next(result_t::return_null());
            }

            return next(result_t::return_null());
        }

    private:
        obj_ptr<HttpHandler> m_pThis;
        obj_ptr<Stream_base> m_stm;
        obj_ptr<Handler_base> m_hdlr;
        ConfigSnapshot m_config;
        obj_ptr<BufferedStream_base> m_stmBuffered;
        obj_ptr<HttpRequest_base> m_req;
        obj_ptr<HttpResponse_base> m_rep;
        obj_ptr<MemoryStream> m_zip;
        obj_ptr<Stream_base> m_body;
        date_t m_d;
        bool m_options;
        bool m_head;
    };

    if (ac.isSync())
        return result_t::nosync();

    obj_ptr<Stream_base> stm = Stream_base::getInstance(v);
    if (stm == NULL) {
        obj_ptr<Message_base> msg = Message_base::getInstance(v);
        if (msg != NULL)
            msg->get_stream(stm);
    }

    if (stm == NULL)
        return result_t::bad_vartype();

    return (new asyncInvoke(this, stm, std::move(ac)))->post(result_t());
}

result_t HttpHandler::enableCrossOrigin(exlib::string allowHeaders, CorsOptions* options)
{
    std::lock_guard<exlib::spinlock> lock(m_configLock);
    m_crossDomain = true;
    m_allowHeaders = allowHeaders;
    m_allowOrigins.clear();
    m_allowCredentials = false;

    if (options != nullptr) {
        if (options->credentials)
            m_allowCredentials = *options->credentials;

        if (options->origins) {
            const auto& origins = *options->origins;
            if (std::holds_alternative<exlib::string>(origins))
                m_allowOrigins.push_back(std::get<exlib::string>(origins));
            else {
                const auto& list = std::get<std::vector<exlib::string>>(origins);
                m_allowOrigins.insert(m_allowOrigins.end(), list.begin(), list.end());
            }
        }
    }

    return result_t();
}

result_t HttpHandler::get_maxHeadersCount(int32_t& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_configLock);
    retVal = m_maxHeadersCount;
    return result_t();
}

result_t HttpHandler::set_maxHeadersCount(int32_t newVal)
{
    if (newVal < 0)
        return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_format("maxHeadersCount must be non-negative, received %d.", newVal).with_result(result_t::out_of_range());

    std::lock_guard<exlib::spinlock> lock(m_configLock);
    m_maxHeadersCount = newVal;
    return result_t();
}

result_t HttpHandler::get_maxHeaderSize(int32_t& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_configLock);
    retVal = m_maxHeaderSize;
    return result_t();
}

result_t HttpHandler::set_maxHeaderSize(int32_t newVal)
{
    if (newVal < 0)
        return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_format("maxHeaderSize must be non-negative, received %d.", newVal).with_result(result_t::out_of_range());

    std::lock_guard<exlib::spinlock> lock(m_configLock);
    m_maxHeaderSize = newVal;
    return result_t();
}

result_t HttpHandler::get_maxBodySize(int32_t& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_configLock);
    retVal = m_maxBodySize;
    return result_t();
}

result_t HttpHandler::set_maxBodySize(int32_t newVal)
{
    std::lock_guard<exlib::spinlock> lock(m_configLock);
    m_maxBodySize = newVal;
    return result_t();
}

result_t HttpHandler::get_enableEncoding(bool& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_configLock);
    retVal = m_enableEncoding;
    return result_t();
}

result_t HttpHandler::set_enableEncoding(bool newVal)
{
    std::lock_guard<exlib::spinlock> lock(m_configLock);
    m_enableEncoding = newVal;
    return result_t();
}

result_t HttpHandler::get_serverName(exlib::string& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_configLock);
    retVal = m_serverName;
    return result_t();
}

result_t HttpHandler::set_serverName(exlib::string newVal)
{
    std::lock_guard<exlib::spinlock> lock(m_configLock);
    m_serverName = newVal;
    return result_t();
}

result_t HttpHandler::get_handler(obj_ptr<Handler_base>& retVal)
{
    retVal = m_hdlr.load();
    return result_t();
}

result_t HttpHandler::set_handler(Handler_base* newVal)
{
    SetPrivate("handler", newVal->wrap());
    m_hdlr = newVal;

    return result_t();
}
}
