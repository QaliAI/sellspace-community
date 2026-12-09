import React from 'react'

export const SELLSPACE_LOGO = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%2310b981'><path d='M13 2 3 14h9l-1 8 10-12h-9z'/></svg>"

export const MOCK_WORKSPACE_ID = 'mock-workspace-uuid-12345'

export const pipelineStages = [
  'New Inquiry',
  'Qualified',
  'Tour Scheduled',
  'Tour Confirmed',
  'Tour Completed',
  'Agreement/Proposal Sent',
  'Negotiation / Objections',
  'Retainer/Deposit Pending',
  'Won - Move-In Scheduled',
  'Won - Active Member',
  'Lost',
  'Nurture',
  'Churn Rescue / VO Downgrade',
]

export const NORMALIZED_FIELDS_OPTIONS = (
  <>
    <option value="ignore">— Ignore Column —</option>
    <option value="needs_review">— Mark Needs Review —</option>
    <optgroup label="Contact Fields">
      <option value="first_name">first_name (First Name)</option>
      <option value="last_name">last_name (Last Name)</option>
      <option value="full_name">full_name (Full Name)</option>
      <option value="email">email (Email Address)</option>
      <option value="phone">phone (Phone Number)</option>
      <option value="job_title">job_title (Job Title)</option>
      <option value="company_name">company_name (Company Name)</option>
      <option value="owner">owner (Representative Owner)</option>
      <option value="lifecycle_stage">lifecycle_stage (Lifecycle Stage)</option>
      <option value="lead_status">lead_status (Lead Status)</option>
      <option value="original_source">original_source (Original Source)</option>
      <option value="latest_source">latest_source (Latest Source)</option>
      <option value="created_at_source">created_at_source (Created At Source)</option>
      <option value="last_activity_at_source">last_activity_at_source (Last Activity At Source)</option>
      <option value="source_record_id">source_record_id (Source Record ID)</option>
    </optgroup>
    <optgroup label="Company Fields">
      <option value="company_name">company_name (Company Name)</option>
      <option value="domain">domain (Website Domain)</option>
      <option value="industry">industry (Industry)</option>
      <option value="company_type">company_type (Company Type)</option>
      <option value="size_estimate">size_estimate (Size Estimate)</option>
      <option value="owner">owner (Company Owner)</option>
      <option value="source_record_id">source_record_id (Source Record ID)</option>
    </optgroup>
    <optgroup label="Opportunity / Deal Fields">
      <option value="opportunity_name">opportunity_name (Opportunity Name)</option>
      <option value="amount">amount (Value / Amount)</option>
      <option value="pipeline">pipeline (Sales Pipeline)</option>
      <option value="stage">stage (Sales Stage)</option>
      <option value="close_date">close_date (Close Date)</option>
      <option value="owner">owner (Opportunity Owner)</option>
      <option value="company_name">company_name (Associated Company)</option>
      <option value="contact_email">contact_email (Contact Email)</option>
      <option value="product_interest">product_interest (Product Interest)</option>
      <option value="location_interest">location_interest (Location Interest)</option>
      <option value="lost_reason">lost_reason (Closed-Lost Reason)</option>
      <option value="source_record_id">source_record_id (Source Record ID)</option>
    </optgroup>
    <optgroup label="OfficeRnD Fields">
      <option value="member_name">member_name (Member Name)</option>
      <option value="member_email">member_email (Member Email)</option>
      <option value="company_name">company_name (Company Name)</option>
      <option value="plan_name">plan_name (Membership Plan Name)</option>
      <option value="membership_status">membership_status (Membership Status)</option>
      <option value="location">location (Building / Site Location)</option>
      <option value="start_date">start_date (Contract Start Date)</option>
      <option value="end_date">end_date (Contract End Date)</option>
      <option value="billing_status">billing_status (Billing Status)</option>
    </optgroup>
  </>
)
