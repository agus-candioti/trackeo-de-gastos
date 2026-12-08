resource "azurerm_static_web_app" "finance" {
  name                = var.static_web_app_name
  resource_group_name = var.resource_group_name
  location            = "centralus"

  sku_tier = "Free"
  sku_size = "Free"

  tags = {
    environment = "Terraform"
    project     = "Trackeo de Gastos"
  } 

  lifecycle {
    ignore_changes = [
      app_settings
    ]
  }  
}