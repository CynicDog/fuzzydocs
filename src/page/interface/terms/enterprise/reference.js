// SPDX-License-Identifier: Apache-2.0
// The Enterprise Business Dictionary's subject area Reference: time, place, measures, identifiers and documents, which
// every other area uses, by ISO 8601, ISO 3166 and UN/CEFACT Recommendation 20.

export const REFERENCE_AREA = ["Reference", [
  ["Time", [
    ["Date", "일자", "dt; day; calendar date; as of date", "A calendar day, written as year, month and day.", "", "ISO 8601"],
    ["Timestamp", "일시", "datetime; date time; ts; created at; updated at", "A date and time of day at which something happened, with its offset from UTC.", "", "ISO 8601"],
    ["Year", "연도", "yr; yyyy; calendar year", "A period of twelve months from 1 January to 31 December, written with four digits.", "", "ISO 8601"],
    ["Quarter", "분기", "qtr; quarter of year; fiscal quarter", "One of the four three-month parts of a year.", "", ""],
    ["Month", "월", "mth; mon; yyyymm; year month", "One of the twelve parts into which a year is divided.", "", "ISO 8601"],
    ["Week", "주", "wk; week number; iso week", "A period of seven days, numbered within the year from Monday.", "", "ISO 8601"],
    ["Days in Period", "기간일수", "number of days; days_in_period; period days", "The number of calendar days in the period being measured.", "", "", "365 for a year."],
    ["Effective Date", "적용시작일", "valid from; effective from; eff_dt; from date; start_dt", "The date from which a record or rule applies.", "", ""],
    ["Expiration Date", "적용종료일", "valid to; effective to; exp_dt; end_dt", "The date after which a record or rule no longer applies.", "", ""],
  ]],
  ["Location", [
    ["Country Code", "국가코드", "country; ctry; cntry; country_cd; nation", "A two-letter code, from ISO 3166-1, for a country.", "", "ISO 3166-1 alpha-2", "US and KR are country codes."],
    ["Region", "지역", "area; state; province; prefecture; region_nm", "A part of a country, or a group of countries, treated as one area.", "", "ISO 3166-2", "States and provinces are regions within a country."],
    ["City", "도시", "town; municipality; city_nm", "The town or other municipality in which an address or facility lies.", "", "schema.org addressLocality"],
    ["Location Code", "위치코드", "location; loc; loc_cd; site code; unlocode", "A code that identifies a place used in trade and transport.", "", "UN/LOCODE", "Ports and inland locations are such places."],
    ["Latitude", "위도", "lat", "The angle, in degrees, of a place north or south of the equator.", "", "WGS 84", "Positive north of the equator, negative south of it."],
    ["Longitude", "경도", "lng; lon; long", "The angle, in degrees, of a place east or west of the prime meridian.", "", "WGS 84", "Positive east of the prime meridian, negative west of it."],
  ]],
  ["Measure", [
    ["Quantity", "수량", "qty; qnty; units; volume", "A number of units of something, counted or measured in a unit of measure.", "", "UN/CEFACT CCTS Quantity"],
    ["Unit of Measure", "단위", "uom; unit; unit_cd; uom_cd; measure unit", "A code for the unit in which a quantity is expressed.", "", "UN/CEFACT Recommendation 20", "EA, KGM and MTR are unit of measure codes."],
    ["Weight", "중량", "wt; gross weight; net weight; weight_kg", "The mass of an item or shipment, in a stated unit of measure.", "", ""],
  ]],
  ["Identifier and status", [
    ["Identifier", "식별자", "id; key; uuid; guid", "A character string that distinguishes one thing from all others within a stated scope.", "", "UN/CEFACT CCTS Identifier"],
    ["Code", "코드", "cd; type code", "A character string, drawn from a defined list, that stands for a value.", "", "UN/CEFACT CCTS Code", "Categories and statuses are often recorded as codes."],
    ["Name", "명칭", "nm; label", "A word or phrase by which something is known.", "", "UN/CEFACT CCTS Text (Name)"],
    ["Description", "설명", "desc; descr; remarks; notes; comment; memo", "Free text that tells what something is or what it is like.", "", "UN/CEFACT CCTS Text"],
    ["Status", "상태", "stat; sts; status_cd", "A code for the stage something has reached in its life.", "", "", "Draft, active and closed are common statuses."],
    ["Indicator", "여부", "flag; flg; yn; y/n; boolean", "A value, true or false, that states whether a condition holds.", "", "UN/CEFACT CCTS Indicator"],
  ]],
  ["Document", [
    ["Document", "문서", "file; record; doc", "A recorded unit of information, on paper or electronic, kept as a whole.", "", "Dublin Core; Hay (1996) Document"],
    ["Document Number", "문서번호", "doc_no; document id; reference number; ref_no; ref", "An identifier that distinguishes one document from all others in a register.", "", "Dublin Core identifier"],
    ["Document Date", "문서일자", "doc_dt; issue date; date issued", "The date on which a document was issued.", "", "Dublin Core date"],
    ["Author", "작성자", "created by; creator; writer; drafter", "The person or organization primarily responsible for making a document.", "", "Dublin Core creator"],
    ["Approver", "승인자", "approved by; approver_nm; signed off by", "The person who approved a document or request.", "", ""],
    ["Approval Date", "승인일", "approved date; appr_dt; date approved", "The date on which a document or request was approved.", "", ""],
  ]],
]];
