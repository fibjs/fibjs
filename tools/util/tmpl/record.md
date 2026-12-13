# Record <%-declare.name%>
<%-declare.doc.descript%>

<%-declare.doc.detail.join('\n')%>

## Fields

<% (fields || []).forEach(function (field) { %>
### <%-field.name%>
<% if (field.doc && field.doc.descript) { %>**<%-field.doc.descript%>**
<% } %>
```JavaScript
<%- (field.required ? 'required ' : '') + field.typeText + ' ' + field.name %><%- field.defaultText ? ' = ' + field.defaultText : '' %>;
```
<% if (field.doc && field.doc.detail && field.doc.detail.length) { %><%-field.doc.detail.join('\n')%><% } %>
<% }); %>
