// SPDX-License-Identifier: Apache-2.0
// The Enterprise Business Dictionary's subject area Party: who the enterprise deals with (parties and their roles,
// people, organizations and their units, contact points), after Silverston's party model, W3C ORG and FIBO.

export const PARTY_AREA = ["Party", [
  ["Party and role", [
    ["Party", "당사자", "counterparty; party_id", "A person or organization of interest to the enterprise.", "", "Silverston (2001) Party; REA Agent; FIBO Party"],
    ["Party Role", "당사자역할", "role; party role type; role_cd", "A capacity in which a party relates to the enterprise.", "", "Silverston (2001) Party Role", "Customer, supplier, employee and partner are common party roles."],
    ["Customer", "고객", "client; buyer; cust; clnt; purchaser", "A party that buys, or may buy, the enterprise's products or services.", "", "Silverston (2001) Customer; Microsoft CDM Account"],
    ["Customer Identifier", "고객번호", "customer id; customer number; cust_id; cust_no; custno; client id; client_no", "An identifier that distinguishes one customer from all others in the enterprise.", "", "ISO/IEC 11179-5 naming"],
    ["Customer Name", "고객명", "cust_nm; client name; customer_name; buyer name", "The name of a customer as the enterprise records it.", "", ""],
    ["Supplier", "공급업체", "vendor; seller; provider; vend; vndr; supp", "A party that sells, or may sell, products or services to the enterprise.", "", "Silverston (2001) Supplier"],
    ["Supplier Identifier", "공급업체번호", "supplier id; vendor id; vendor number; vendor_no; vend_cd; supp_id; vendor_id", "An identifier that distinguishes one supplier from all others in the enterprise.", "", ""],
    ["Supplier Name", "공급업체명", "vendor name; vend_nm; supp_nm; supplier_name", "The name of a supplier as the enterprise records it.", "", ""],
    ["Partner", "협력사", "business partner; alliance partner; channel partner", "A party with which the enterprise cooperates under an agreement for mutual benefit.", "", ""],
    ["Competitor", "경쟁사", "rival; competitor name; comp_nm", "An organization offering products or services that customers could buy instead of the enterprise's.", "", "Enterprise Ontology Competitor"],
  ]],
  ["Person", [
    ["Person", "개인", "individual; natural person; person_id", "A human being of interest to the enterprise, apart from any role played.", "", "Silverston (2001) Person; schema.org Person"],
    ["Person Name", "성명", "full name; full_nm; person_nm; name of person", "The name by which a person is known, written in full.", "", "schema.org Person name"],
    ["Given Name", "이름", "first name; first_nm; fname; forename", "The part of a person's name that identifies the person within a family.", "", "schema.org givenName"],
    ["Family Name", "성", "last name; surname; last_nm; lname", "The part of a person's name shared with the person's family.", "", "schema.org familyName"],
    ["Birth Date", "생년월일", "date of birth; dob; birth_dt; birthday", "The date on which a person was born.", "", "ISO 8601 date"],
    ["Gender Code", "성별", "gender; sex; sex_cd; gender_cd", "A code for a person's gender as the person or a governing scheme records it.", "", "ISO/IEC 5218"],
    ["National Identifier", "주민등록번호", "national id; national id number; ssn; social security number; resident registration number; rrn", "An identifier a government assigns to a person for civil, social security or tax purposes.", "", "Personal data under ISO/IEC 29100"],
    ["Nationality Code", "국적", "nationality; citizenship; nat_cd", "A code, from ISO 3166-1, for the country of which a person is a citizen.", "", "ISO 3166-1 alpha-2"],
  ]],
  ["Organization", [
    ["Organization", "조직", "company; firm; enterprise; corporation; org", "A group of people organized for a purpose and recognized as a party in its own right.", "", "Silverston (2001) Organization; schema.org Organization; W3C ORG FormalOrganization"],
    ["Legal Entity", "법인", "legal person; incorporated entity; corp", "An organization with legal rights and obligations of its own.", "", "FIBO LegalEntity", "A company registered under law is a typical legal entity."],
    ["Legal Entity Identifier", "LEI", "lei; lei_cd; lei code", "A 20-character code that identifies a legal entity taking part in financial transactions.", "", "ISO 17442"],
    ["Business Registration Number", "사업자등록번호", "business number; tax id; tax identification number; brn; biz_no; ein; vat number; tin", "An identifier a tax authority assigns to an organization that conducts business.", "", ""],
    ["Organization Name", "회사명", "company name; corporate name; org_nm; corp_nm; firm name; legal name", "The name under which an organization is registered or known.", "", "schema.org legalName"],
    ["Industry Code", "업종코드", "industry; sector; isic; naics; sic; ind_cd; industry classification", "A code, from an industry classification, for the economic activity an organization mainly carries out.", "", "UN ISIC Rev. 4; NAICS", "ISIC and NAICS are such classifications."],
  ]],
  ["Organizational unit", [
    ["Organizational Unit", "조직단위", "org unit; org_unit; organisational unit", "A part of an organization that has its own purpose and is managed as a whole.", "", "W3C ORG OrganizationalUnit; Enterprise Ontology Organisational Unit", "Divisions, departments and teams are organizational units."],
    ["Department", "부서", "dept; department name; dept_nm; division name", "An organizational unit responsible for one function of the enterprise.", "", "schema.org department"],
    ["Department Code", "부서코드", "dept_cd; dept_id; department id; department number; dept_no", "A code that identifies a department within the enterprise.", "", ""],
    ["Business Unit", "사업부", "bu; business segment", "An organizational unit that runs a line of business and answers for its own revenue and cost.", "", "Microsoft CDM BusinessUnit", "In an insurer, a line of business is a class of insurance: Line of Business Code."],
    ["Manager", "관리자", "supervisor; head; mgr; manager name; mgr_nm", "A person who directs an organizational unit or the work of other people.", "", ""],
  ]],
  ["Contact", [
    ["Contact Person", "담당자", "contact; contact name; person in charge; pic; contact_nm", "A person whom the enterprise deals with on behalf of a party.", "", "Microsoft CDM Contact"],
    ["Email Address", "이메일", "email; e-mail; mail; email_addr; email address", "An address to which electronic mail is delivered.", "", "IETF RFC 5322"],
    ["Telephone Number", "전화번호", "phone; telephone; tel; phone number; phone_no; mobile; mobile number; cell phone; fax", "A number at which a party is reached by telephone.", "", "ITU-T E.164"],
    ["Postal Address", "주소", "address; addr; mailing address; street address; address line", "A location to which postal mail is delivered, written as street, city, region, postal code and country.", "", "schema.org PostalAddress; UPU S42"],
    ["Postal Code", "우편번호", "zip; zip code; postcode; zip_cd; post_cd; postal_cd", "A code a postal service assigns to an area for sorting mail.", "", "schema.org postalCode"],
  ]],
]];
