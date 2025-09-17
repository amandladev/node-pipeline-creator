# 🚀 Pipeline Creator CLI - Node.js Version

Una herramienta CLI moderna para crear pipelines CI/CD avanzados en AWS con soporte completo para testing, code quality, security scanning y deployment automatizado.

## ✨ Características Principales

### 🎯 Pipeline Stages Avanzados
- **Testing Stage**: Pruebas unitarias, integración y E2E con cobertura de código configurable
- **Code Quality**: Integración con SonarQube Cloud para análisis de calidad de código
- **Security Scanning**: Detección de vulnerabilidades, dependencias y secretos
- **Deployment**: Despliegue automatizado a múltiples entornos con aprobaciones manuales

### 🛠️ Tipos de Deployment Soportados
- **ECS**: Contenedores en Amazon ECS con blue-green deployment
- **Lambda**: Funciones serverless con deployment automático
- **S3**: Sitios web estáticos con invalidación de CloudFront
- **EC2**: Aplicaciones tradicionales con AWS CodeDeploy

### 🔧 Herramientas Integradas
- **SonarQube Cloud**: Análisis de calidad y cobertura de código
- **Security Tools**: Snyk, detect-secrets, dependency check
- **AWS CodePipeline**: Orquestación de pipeline completa
- **AWS CodeBuild**: Ejecución de builds especializados
- **SNS Notifications**: Notificaciones de estado del pipeline

## 📦 Instalación

```bash
# Clonar el repositorio
git clone [repo-url]
cd creator_n

# Instalar dependencias
npm install

# Compilar el proyecto
npm run build

# Hacer el CLI ejecutable (opcional)
npm link
```

## 🚀 Uso Básico

### Inicializar un Proyecto
```bash
pipeline init mi-proyecto --template nodejs-api
cd mi-proyecto
```

### Desplegar Pipeline Básico
```bash
pipeline deploy --environment dev --region us-east-1
```

### Desplegar Pipeline Avanzado con Todas las Etapas
```bash
pipeline deploy \
  --enable-testing \
  --coverage-threshold 85 \
  --enable-sonar \
  --sonar-project mi-proyecto \
  --sonar-org mi-organizacion \
  --enable-security \
  --enable-deploy-stage \
  --deploy-approval \
  --environment prod \
  --region us-east-1
```

## 📋 Comandos Disponibles

### `pipeline init <nombre> [options]`
Inicializa un nuevo proyecto de pipeline.

```bash
pipeline init mi-proyecto --template nodejs-api --region us-west-2
```

**Opciones:**
- `--template <tipo>`: Tipo de template (nodejs-api, python-api, react-frontend, etc.)
- `--region <region>`: Región AWS (default: us-east-1)

### `pipeline deploy [options]`
Despliega el pipeline a AWS con etapas avanzadas configurables.

```bash
pipeline deploy --enable-testing --enable-sonar --enable-security
```

**Opciones principales:**
- `-e, --environment <env>`: Entorno de despliegue (default: dev)
- `-r, --region <region>`: Región AWS (default: us-east-1)
- `-s, --stack-name <name>`: Nombre personalizado del stack CDK
- `--dry-run`: Mostrar lo que se desplegaría sin ejecutar
- `--skip-confirm`: Saltar confirmaciones de usuario

**Opciones de Testing:**
- `--enable-testing`: Habilitar etapa de testing
- `--coverage-threshold <number>`: Umbral de cobertura (default: 80%)

**Opciones de Code Quality:**
- `--enable-sonar`: Habilitar SonarQube Cloud
- `--sonar-project <key>`: Clave del proyecto en SonarCloud
- `--sonar-org <org>`: Organización en SonarCloud

**Opciones de Security:**
- `--enable-security`: Habilitar security scanning

**Opciones de Deployment:**
- `--enable-deploy-stage`: Habilitar etapa de deployment
- `--deploy-approval`: Requerir aprobación manual para deployment

### `pipeline logs [options]`
Muestra los logs del pipeline.

```bash
pipeline logs --follow --stage build
```

### `pipeline notifications [options]`
Configura notificaciones del pipeline.

```bash
pipeline notifications --slack-webhook https://hooks.slack.com/...
```

### `pipeline status`
Muestra el estado actual del pipeline.

### `pipeline generate [options]`
Genera archivos de pipeline desde templates.

### `pipeline templates`
Lista todos los templates disponibles.

## 🏗️ Arquitectura del Pipeline

### Pipeline Básico
```
Source → Build → Deploy
```

### Pipeline Avanzado Completo
```
Source → Build → Test → Code Quality → Security → Approval → Deploy
```

### Etapas Detalladas

#### 1. **Source Stage**
- Obtiene código desde AWS CodeCommit
- Activa el pipeline en cada commit

#### 2. **Build Stage**
- Compila el código
- Construye imágenes Docker
- Sube artefactos a ECR/S3

#### 3. **Test Stage** (Opcional)
- **Unit Tests**: Pruebas unitarias con Jest/PyTest
- **Integration Tests**: Pruebas de integración
- **E2E Tests**: Pruebas end-to-end con Cypress/Playwright
- **Coverage**: Reporte de cobertura con umbral configurable

#### 4. **Code Quality Stage** (Opcional)
- **SonarQube Cloud**: Análisis de calidad de código
- **ESLint/Prettier**: Linting y formateo
- **Quality Gate**: Bloqueo en caso de no cumplir estándares

#### 5. **Security Stage** (Opcional)
- **Dependency Check**: Análisis de vulnerabilidades en dependencias
- **Secrets Scanning**: Detección de credenciales expuestas
- **Vulnerability Scanning**: Análisis con Snyk

#### 6. **Approval Stage** (Opcional)
- **Manual Approval**: Aprobación humana requerida
- **SNS Notifications**: Notificaciones a equipos

#### 7. **Deploy Stage** (Opcional)
- **Multi-Environment**: Despliegue a múltiples entornos
- **Blue-Green**: Estrategias de despliegue avanzadas
- **Rollback**: Capacidad de rollback automático

## 🔧 Configuración Avanzada

### Variables de Entorno para SonarCloud
```bash
export SONAR_TOKEN=your_sonar_token
export SONAR_PROJECT_KEY=your_project_key
export SONAR_ORGANIZATION=your_org
```

### Variables de Entorno para Security Scanning
```bash
export SNYK_TOKEN=your_snyk_token
```

### Configuración de Buildspecs

El CLI genera automáticamente buildspecs específicos para cada etapa:

- `pipeline/buildspec.yml` - Build principal
- `pipeline/buildspec-test.yml` - Testing
- `pipeline/buildspec-sonar.yml` - SonarQube analysis
- `pipeline/buildspec-security.yml` - Security scanning
- `pipeline/buildspec-deploy-{type}.yml` - Deployment específico

## 📊 Métricas y Monitoreo

### CloudWatch Logs
Todos los logs se envían automáticamente a CloudWatch con grupos organizados por:
- `/aws/codebuild/project-name-build`
- `/aws/codebuild/project-name-test`
- `/aws/codebuild/project-name-security`
- `/aws/codepipeline/pipeline-name`

### SNS Notifications
Notificaciones automáticas para:
- ✅ Pipeline exitoso
- ❌ Pipeline fallido  
- ⏸️ Aprobación requerida
- 🚀 Deployment completado

### Outputs del Stack
El deployment genera automáticamente:
- Repository Clone URL
- ECR Repository URI
- Pipeline Console URL
- Website URLs (para S3)
- Notification Topic ARN

## 🛡️ Mejores Prácticas de Seguridad

### 1. Gestión de Secretos
```bash
# Usar AWS Secrets Manager para credenciales sensibles
aws secretsmanager create-secret \
  --name prod/sonarcloud/token \
  --secret-string "your-token"
```

### 2. IAM Roles Mínimos
El CLI crea automáticamente roles IAM con permisos mínimos necesarios.

### 3. Security Scanning Obligatorio
```bash
# Hacer security scanning obligatorio en producción
pipeline deploy --enable-security --environment prod
```

## 🔄 Flujo de Trabajo Recomendado

### Para Desarrollo
```bash
# 1. Inicializar proyecto
pipeline init mi-app --template nodejs-api

# 2. Desplegar pipeline de desarrollo (rápido)
pipeline deploy --environment dev

# 3. Hacer cambios y push
git add . && git commit -m "feature: nueva funcionalidad"
git push origin main
```

### Para Producción
```bash
# Desplegar pipeline completo con todas las etapas de calidad
pipeline deploy \
  --environment prod \
  --enable-testing \
  --coverage-threshold 90 \
  --enable-sonar \
  --enable-security \
  --deploy-approval \
  --region us-east-1
```

## 🎯 Ejemplos de Uso por Tipo de Proyecto

### API Node.js con Express
```bash
pipeline init mi-api --template nodejs-api
cd mi-api
pipeline deploy --enable-testing --enable-sonar --sonar-project mi-api-key
```

### Aplicación React
```bash
pipeline init mi-frontend --template react-frontend  
cd mi-frontend
pipeline deploy --enable-testing --enable-deploy-stage
```

### Función Lambda
```bash
pipeline init mi-lambda --template lambda-function
cd mi-lambda  
pipeline deploy --enable-security --enable-deploy-stage
```

## 🐛 Troubleshooting

### Error: AWS credentials not configured
```bash
aws configure
# O usando environment variables:
export AWS_ACCESS_KEY_ID=your_key
export AWS_SECRET_ACCESS_KEY=your_secret
export AWS_DEFAULT_REGION=us-east-1
```

### Error: CDK not bootstrapped
```bash
cdk bootstrap aws://ACCOUNT-ID/REGION
```

### Error: SonarCloud authentication failed
```bash
export SONAR_TOKEN=your_sonar_cloud_token
```

### Pipeline stuck en approval stage
Verificar SNS topic y aprobar manualmente en la consola AWS.

## 📈 Métricas de Ejemplo

### Pipeline Exitoso con Todas las Etapas
```
✅ Source: 30s
✅ Build: 2m 15s  
✅ Test: 1m 45s (Coverage: 85%)
✅ Code Quality: 1m 30s (Quality Gate: Passed)
✅ Security: 2m 00s (No vulnerabilities found)
⏸️ Approval: Pending manual approval
✅ Deploy: 3m 00s (Deployment successful)

Total time: ~11 minutes
```

## 🤝 Contribuir

1. Fork el repositorio
2. Crear feature branch (`git checkout -b feature/amazing-feature`)
3. Commit cambios (`git commit -m 'Add amazing feature'`)
4. Push al branch (`git push origin feature/amazing-feature`)
5. Crear Pull Request

## 📄 License

MIT License - ver [LICENSE](LICENSE) para detalles.

---

**¡Creado con ❤️ para facilitar DevOps en AWS!**