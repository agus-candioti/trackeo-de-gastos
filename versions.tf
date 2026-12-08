terraform {
  required_version = ">= 1.5"

  # Remote backend for storing Terraform state in Azure Storage -- Configured in GitHub Actions
  backend "azurerm" {
    # Placeholder values for Terraform validation; overridden by -backend-config in CI/CD.
    resource_group_name  = "TDG01"
    storage_account_name = "tdgsa01"
    container_name       = "tfstate"
    key                  = "dev.tfstate"
  }

  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "= 4.79.0"
    }
    azapi = {
      source  = "azure/azapi"
      version = "~> 2.0"
    }
  }
}

provider "azurerm" {
  subscription_id     = var.subscription_id
  storage_use_azuread = true

  features {
    key_vault {
      purge_soft_delete_on_destroy    = true
      recover_soft_deleted_key_vaults = true
    }
  }
}