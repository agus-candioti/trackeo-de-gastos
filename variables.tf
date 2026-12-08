variable static_web_app_name {
  description = "The name of the static web app."
  type        = string
}

variable resource_group_name {
  description = "The name of the resource group."
  type        = string
}

variable subscription_id {
  description = "The Azure subscription ID."
  type        = string
}

variable storage_account_name {
  description = "The name of the storage account for Terraform state."
  type        = string
}